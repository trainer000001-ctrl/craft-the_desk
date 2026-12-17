import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { CraftPrincipal, HookTriggerEvent, WorkspaceData } from '@craft/types';
import {
  createDefaultPrincipal,
  evaluateCollectionPolicy,
  generateOpenApiSpec,
  getMcpToolDefinitions,
  isValidCraftRole,
  isValidRecordId,
} from '@craft/manifest';
import {
  analyzeKnowledgeHealth,
  buildGroundedContextSnippets,
  computeLineDiff,
  cosineSimilarity,
  exportWorkspaceToMarkdownVault,
  parseMarkdownVaultFiles,
  runHybridGraphRetrieval,
} from '@craft/core';
import {
  ApiKeyAccessError,
  ApiKeyValidationError,
  CollectionAccessError,
  CollectionNotFoundError,
  CollectionValidationError,
  getCraftDb,
  hashEmbeddingText,
  type CraftDbInstance,
} from '@craft/db';
import {
  AiConfigurationError,
  askCraftBrain,
  embedTextVector,
  extractCapture,
  extractLiveUrlCapture,
  extractMultimodalCapture,
  isAiConfigured,
  runAgentAnalysis,
  runGroundedAgentLoop,
  runMultiAgentPlaybook,
  transcribeAudioCapture,
} from '@craft/ai';
import { realtimeBroker } from './realtime';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const WORKSPACE_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;
const largeBinaryJson = express.json({ limit: '12mb' });

function isValidWorkspaceId(value: unknown): value is string {
  return typeof value === 'string' && WORKSPACE_ID_RE.test(value);
}

function isValidWorkspacePayload(value: unknown): value is WorkspaceData {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return (
    isValidWorkspaceId(candidate.id) &&
    typeof candidate.name === 'string' &&
    typeof candidate.code === 'string' &&
    Array.isArray(candidate.knowledge) &&
    Array.isArray(candidate.projects) &&
    Array.isArray(candidate.sources) &&
    Array.isArray(candidate.inbox) &&
    Array.isArray(candidate.edges) &&
    Array.isArray(candidate.agents) &&
    Array.isArray(candidate.agentRuns) &&
    Array.isArray(candidate.agentApprovals) &&
    Array.isArray(candidate.activity)
  );
}

async function resolvePrincipal(req: Request, db: CraftDbInstance): Promise<CraftPrincipal | null> {
  const authHeader = req.header('authorization');
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    const rawToken = authHeader.slice(7).trim();
    if (rawToken.startsWith('craft_sess_')) {
      const sessionMatch = await db.auth.verifySessionToken(rawToken);
      return sessionMatch ? sessionMatch.principal : null;
    }
    const verifiedKey = await db.apiKeys.verifyBearerToken(rawToken);
    if (!verifiedKey) return null;
    return verifiedKey;
  }

  const rawRole = req.header('x-craft-role');
  const role = isValidCraftRole(rawRole) ? rawRole : 'owner';
  const rawActor = req.header('x-craft-actor');
  const actor =
    typeof rawActor === 'string' && rawActor.trim()
      ? rawActor.replace(/[\r\n\0]/g, '').trim().slice(0, 60)
      : role === 'owner'
        ? 'You'
        : `Role:${role}`;

  return createDefaultPrincipal(role, actor);
}

function handleApiError(res: Response, err: unknown) {
  if (err instanceof CollectionAccessError || err instanceof ApiKeyAccessError) {
    res.status(403).json({ error: err.message });
    return;
  }
  if (err instanceof CollectionValidationError) {
    res.status(400).json({ error: err.message, fieldErrors: err.fieldErrors });
    return;
  }
  if (err instanceof ApiKeyValidationError) {
    res.status(400).json({ error: err.message });
    return;
  }
  if (err instanceof CollectionNotFoundError) {
    res.status(404).json({ error: err.message });
    return;
  }
  res.status(500).json({ error: 'Collection operation failed.' });
}

async function computeWorkspaceVectorScores(
  db: CraftDbInstance,
  workspaceId: string,
  query: string
): Promise<Map<string, number> | undefined> {
  const stored = await db.embeddings.getWorkspaceEmbeddings(workspaceId);
  if (stored.size === 0) return undefined;
  const queryVec = await embedTextVector(query);
  if (!queryVec) return undefined;
  const scores = new Map<string, number>();
  for (const [itemId, entry] of stored.entries()) {
    const sim = cosineSimilarity(queryVec, entry.vector);
    if (sim > 0) scores.set(itemId, sim);
  }
  return scores;
}

async function executeAndPersistPlaybook(
  db: CraftDbInstance,
  ws: WorkspaceData,
  focusQuery: string,
  principal: CraftPrincipal,
  triggerContext?: string
) {
  const startedAt = new Date().toISOString();
  const vectorScores = await computeWorkspaceVectorScores(db, ws.id, focusQuery);
  const { stages, proposal } = await runMultiAgentPlaybook({
    workspace: ws,
    focusQuery,
    triggerContext,
    vectorScores,
  });

  const targetPage = ws.knowledge.find((k) => k.id === proposal.targetKnowledgeId) ?? ws.knowledge[0];
  const diff = computeLineDiff(targetPage.content, proposal.proposedFullContent);
  const completedAt = new Date().toISOString();
  const leadAgent = ws.agents[0];
  const leadAgentId = leadAgent?.id ?? 'agt-playbook';
  const leadAgentName = 'Playbook (Researcher → Critic → Synthesizer)';

  const runRecord = await db.collections.createRecord(
    'agent_runs',
    {
      agentId: leadAgentId,
      operation: proposal.operationSummary,
      targetLabel: targetPage.title,
      targetId: targetPage.id,
      status: 'waiting_for_review',
      startedAt,
      completedAt,
      readOps: proposal.readOps,
      writeOps: 1,
      contextTokens: Math.min(36000, proposal.proposedFullContent.length * 3),
      resultSummary: `${proposal.rationale} (${diff.summary})`,
    },
    { workspaceId: ws.id, principal, actor: leadAgentName }
  );

  const approvalRecord = await db.collections.createRecord(
    'agent_approvals',
    {
      agentId: leadAgentId,
      agentName: leadAgentName,
      title: proposal.proposalTitle,
      actionType: 'append_knowledge',
      targetKnowledgeId: targetPage.id,
      secondaryKnowledgeId: proposal.suggestedLinkTargetId ?? null,
      proposedRelation: proposal.suggestedLinkRelation,
      proposedContent: proposal.proposedNote,
      beforeSnapshot: targetPage.content,
      afterSnapshot: proposal.proposedFullContent,
      diffSummary: diff.summary,
      citedSourceIds: proposal.citedSourceIds,
      toolTrace: proposal.toolTrace,
      rationale: proposal.rationale,
      createdAt: completedAt,
      status: 'pending',
    },
    { workspaceId: ws.id, principal, actor: leadAgentName }
  );

  const activityRecord = await db.collections.createRecord(
    'activity',
    {
      timestamp: completedAt,
      type: 'agent_action',
      actorName: leadAgentName,
      actorType: 'agent',
      summary: `Playbook staged "${proposal.proposalTitle}" (${diff.summary})`,
      detail: proposal.rationale,
      targetType: 'knowledge',
      targetId: targetPage.id,
      targetTitle: targetPage.title,
    },
    { workspaceId: ws.id, principal, actor: leadAgentName }
  );

  realtimeBroker.broadcast({
    type: 'record.created',
    collection: 'agent_approvals',
    recordId: String(approvalRecord.id),
    workspaceId: ws.id,
    record: approvalRecord,
    actor: leadAgentName,
  });
  realtimeBroker.broadcast({
    type: 'record.created',
    collection: 'agent_runs',
    recordId: String(runRecord.id),
    workspaceId: ws.id,
    record: runRecord,
    actor: leadAgentName,
  });
  realtimeBroker.broadcast({
    type: 'record.created',
    collection: 'activity',
    recordId: String(activityRecord.id),
    workspaceId: ws.id,
    record: activityRecord,
    actor: leadAgentName,
  });

  return {
    result: {
      focusQuery,
      targetKnowledgeId: targetPage.id,
      targetKnowledgeTitle: targetPage.title,
      stages,
      approvalId: String(approvalRecord.id),
      diffSummary: diff.summary,
      citedSourceIds: proposal.citedSourceIds,
    },
    run: runRecord,
    approval: approvalRecord,
  };
}

async function triggerCollectionHooks(
  db: CraftDbInstance,
  collectionName: string,
  triggerEvent: HookTriggerEvent,
  record: Record<string, any>,
  workspaceId: string | undefined,
  principal: CraftPrincipal
): Promise<void> {
  if (!workspaceId) return;
  if (!['inbox', 'sources', 'knowledge'].includes(collectionName)) return;

  try {
    const matching = await db.hooks.findMatchingHooks(collectionName, triggerEvent, workspaceId);
    if (matching.length === 0) return;

    const ws = await db.repository.findById(workspaceId);
    if (!ws || ws.knowledge.length === 0) return;

    const title = String(record.title ?? record.name ?? record.id ?? collectionName);
    for (const hook of matching.slice(0, 2)) {
      await db.hooks.markHookTriggered(hook.id);
      realtimeBroker.broadcast({
        type: 'hook.triggered',
        collection: '_hooks',
        recordId: hook.id,
        workspaceId,
        actor: `Hook:${hook.name}`,
      });

      if (hook.actionType === 'run_multi_agent_pipeline') {
        await executeAndPersistPlaybook(
          db,
          ws,
          `${title} — ${hook.targetPrompt}`,
          createDefaultPrincipal('owner', `Hook:${hook.name}`),
          `Auto-triggered by ${collectionName}:${triggerEvent} on "${title}"`
        );
      } else if (hook.actionType === 'flag_health_audit') {
        const health = analyzeKnowledgeHealth(ws);
        const ev = await db.collections.createRecord(
          'activity',
          {
            timestamp: new Date().toISOString(),
            type: health.contradictionCount > 0 ? 'contradiction_detected' : 'agent_action',
            actorName: `Hook: ${hook.name}`,
            actorType: 'agent',
            summary: `Health Radar audited workspace (${health.score}% score, ${health.issues.length} signal${health.issues.length === 1 ? '' : 's'})`,
            detail: `Triggered by ${collectionName}:${triggerEvent} on "${title}". Orphans: ${health.orphanCount}, Red Links: ${health.unresolvedLinkCount}, Contradictions: ${health.contradictionCount}.`,
            targetType: collectionName === 'sources' ? 'source' : collectionName === 'inbox' ? 'inbox' : 'knowledge',
            targetId: String(record.id ?? ws.knowledge[0].id),
            targetTitle: title,
          },
          { workspaceId, principal: createDefaultPrincipal('owner', `Hook:${hook.name}`) }
        );
        realtimeBroker.broadcast({
          type: 'record.created',
          collection: 'activity',
          recordId: String(ev.id),
          workspaceId,
          record: ev,
          actor: principal.actor,
        });
      }
    }
  } catch {
    // Hooks run best-effort asynchronously so mutations never fail on background hooks
  }
}

async function startServer() {
  const db = await getCraftDb();
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // Health & MikroORM SQLite introspection
  app.get('/api/health', async (_req, res) => {
    try {
      const dbStats = await db.repository.getStats();
      res.json({
        ok: true,
        aiReady: isAiConfigured(),
        realtimeClients: realtimeBroker.getClientCount(),
        db: dbStats,
      });
    } catch {
      res.status(500).json({ ok: false, error: 'Database health check failed.' });
    }
  });

  // ============================================================================
  // REALTIME SERVER-SENT EVENTS (SSE) STREAM (/api/realtime)
  // ============================================================================

  app.get('/api/realtime', (req, res) => {
    const rawWs = typeof req.query.workspaceId === 'string' ? req.query.workspaceId : undefined;
    const workspaceId = rawWs && isValidWorkspaceId(rawWs) ? rawWs : null;
    realtimeBroker.subscribe(req, res, workspaceId);
  });

  // ============================================================================
  // LOCAL MIKROORM AUTHENTICATION & WORKSPACE MEMBERSHIPS (/api/auth/*)
  // ============================================================================

  app.get('/api/auth/me', async (req, res) => {
    try {
      const hasRegisteredUsers = (await db.auth.countUsers()) > 0;
      const authHeader = req.header('authorization');
      if (authHeader && authHeader.toLowerCase().startsWith('bearer craft_sess_')) {
        const token = authHeader.slice(7).trim();
        const match = await db.auth.verifySessionToken(token);
        if (match) {
          res.json({ authenticated: true, user: match.user, principal: match.principal, hasRegisteredUsers });
          return;
        }
      }
      const fallback = await resolvePrincipal(req, db);
      res.json({ authenticated: false, user: null, principal: fallback, hasRegisteredUsers });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.post('/api/auth/register', async (req, res) => {
    try {
      const result = await db.auth.registerUser({
        email: req.body?.email,
        displayName: req.body?.displayName,
        password: req.body?.password,
      });
      res.status(201).json(result);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    try {
      const result = await db.auth.loginUser({
        email: req.body?.email,
        password: req.body?.password,
      });
      if (!result) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }
      res.json(result);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.post('/api/auth/logout', async (req, res) => {
    const authHeader = req.header('authorization');
    if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
      await db.auth.logoutSession(authHeader.slice(7).trim());
    }
    res.json({ ok: true });
  });

  app.get('/api/auth/users', async (req, res) => {
    const principal = await resolvePrincipal(req, db);
    if (!principal) {
      res.status(401).json({ error: 'Invalid or expired credentials.' });
      return;
    }
    try {
      const users = await db.auth.listUsers(principal);
      res.json({ users });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.patch('/api/auth/users/:id/role', async (req, res) => {
    const principal = await resolvePrincipal(req, db);
    if (!principal) {
      res.status(401).json({ error: 'Invalid or expired credentials.' });
      return;
    }
    if (!isValidRecordId(req.params.id)) {
      res.status(400).json({ error: 'Invalid user ID.' });
      return;
    }
    try {
      const user = await db.auth.updateUserRole(req.params.id, req.body?.role, principal);
      res.json({ user });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // ============================================================================
  // EVENT-DRIVEN COLLECTION HOOKS (/api/hooks)
  // ============================================================================

  app.get('/api/hooks', async (req, res) => {
    const rawWs = typeof req.query.workspaceId === 'string' ? req.query.workspaceId : undefined;
    const workspaceId = rawWs && isValidWorkspaceId(rawWs) ? rawWs : undefined;
    try {
      const hooks = await db.hooks.listHooks(workspaceId);
      res.json({ hooks });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.post('/api/hooks', async (req, res) => {
    const principal = await resolvePrincipal(req, db);
    if (!principal) {
      res.status(401).json({ error: 'Invalid credentials.' });
      return;
    }
    try {
      const hook = await db.hooks.createHook(
        {
          name: req.body?.name,
          collectionName: req.body?.collectionName,
          triggerEvent: req.body?.triggerEvent,
          actionType: req.body?.actionType,
          targetPrompt: req.body?.targetPrompt,
          enabled: req.body?.enabled,
          workspaceId: isValidWorkspaceId(req.body?.workspaceId) ? req.body.workspaceId : null,
        },
        principal
      );
      realtimeBroker.broadcast({
        type: 'record.created',
        collection: '_hooks',
        recordId: hook.id,
        workspaceId: hook.workspaceId,
        actor: principal.actor,
      });
      res.status(201).json({ hook });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.patch('/api/hooks/:id', async (req, res) => {
    const principal = await resolvePrincipal(req, db);
    if (!principal) {
      res.status(401).json({ error: 'Invalid credentials.' });
      return;
    }
    if (!isValidRecordId(req.params.id)) {
      res.status(400).json({ error: 'Invalid hook ID.' });
      return;
    }
    try {
      const hook = await db.hooks.toggleHook(req.params.id, Boolean(req.body?.enabled), principal);
      realtimeBroker.broadcast({
        type: 'record.updated',
        collection: '_hooks',
        recordId: hook.id,
        workspaceId: hook.workspaceId,
        actor: principal.actor,
      });
      res.json({ hook });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.delete('/api/hooks/:id', async (req, res) => {
    const principal = await resolvePrincipal(req, db);
    if (!principal) {
      res.status(401).json({ error: 'Invalid credentials.' });
      return;
    }
    if (!isValidRecordId(req.params.id)) {
      res.status(400).json({ error: 'Invalid hook ID.' });
      return;
    }
    try {
      await db.hooks.deleteHook(req.params.id, principal);
      realtimeBroker.broadcast({
        type: 'record.deleted',
        collection: '_hooks',
        recordId: req.params.id,
        workspaceId: null,
        actor: principal.actor,
      });
      res.json({ deleted: true, id: req.params.id });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // ============================================================================
  // EXTERNAL AGENT BRIDGE: DYNAMIC OPENAPI 3.1 & POLICY-ENFORCED MCP SERVER
  // ============================================================================

  app.get('/api/openapi.json', async (_req, res) => {
    try {
      const summaries = await db.collections.listCollections();
      const spec = generateOpenApiSpec(summaries.map((s) => s.manifest));
      res.json(spec);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.get('/api/mcp/tools', async (_req, res) => {
    try {
      const summaries = await db.collections.listCollections();
      const tools = getMcpToolDefinitions(summaries.map((s) => s.manifest));
      res.json({ protocol: 'mcp-http-v1', tools });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.post('/api/mcp/call', async (req, res) => {
    const principal = await resolvePrincipal(req, db);
    if (!principal) {
      res.status(401).json({ error: 'Invalid or revoked Bearer token.' });
      return;
    }

    const toolName = typeof req.body?.tool === 'string' ? req.body.tool.trim() : '';
    const args = (req.body?.arguments && typeof req.body.arguments === 'object'
      ? req.body.arguments
      : {}) as Record<string, unknown>;
    const workspaceId = isValidWorkspaceId(req.body?.workspaceId) ? req.body.workspaceId : 'ws-foundry';

    try {
      switch (toolName) {
        case 'search_brain': {
          const manifest = await db.collections.resolveManifest('knowledge');
          const policy = evaluateCollectionPolicy(manifest, 'list', principal);
          if (!policy.allowed) {
            res.status(403).json({ error: policy.reason });
            return;
          }
          const ws = await db.repository.findById(workspaceId);
          if (!ws) {
            res.status(404).json({ error: 'Workspace not found.' });
            return;
          }
          const query = String(args.query ?? '').trim();
          const limit = Math.min(12, Math.max(1, Number(args.limit) || 5));
          const vectorScores = await computeWorkspaceVectorScores(db, ws.id, query);
          const hits = runHybridGraphRetrieval(ws, query, limit, vectorScores);
          res.json({ tool: toolName, principal: principal.actor, workspaceId, count: hits.length, hits });
          return;
        }
        case 'read_page': {
          const manifest = await db.collections.resolveManifest('knowledge');
          const policy = evaluateCollectionPolicy(manifest, 'view', principal);
          if (!policy.allowed) {
            res.status(403).json({ error: policy.reason });
            return;
          }
          const ws = await db.repository.findById(workspaceId);
          if (!ws) {
            res.status(404).json({ error: 'Workspace not found.' });
            return;
          }
          const lookup = String(args.pageIdOrTitle ?? '').trim().toLowerCase();
          const page = ws.knowledge.find(
            (k) => k.id.toLowerCase() === lookup || k.slug.toLowerCase() === lookup || k.title.toLowerCase() === lookup
          );
          if (!page) {
            res.status(404).json({ error: `Knowledge page "${String(args.pageIdOrTitle ?? '')}" not found.` });
            return;
          }
          const edges = ws.edges.filter((e) => e.sourceId === page.id || e.targetId === page.id);
          res.json({ tool: toolName, page, edges });
          return;
        }
        case 'list_collections': {
          const summaries = await db.collections.listCollections(workspaceId);
          const kind = typeof args.kind === 'string' ? args.kind : 'all';
          const filtered = summaries
            .filter((s) => s.name !== '_api_keys' && s.name !== '_users')
            .filter((s) => kind === 'all' || s.kind === kind)
            .map((s) => ({
              name: s.name,
              label: s.label,
              kind: s.kind,
              recordCount: s.recordCount,
              fieldCount: s.fieldCount,
              rules: s.rules,
            }));
          res.json({ tool: toolName, collections: filtered });
          return;
        }
        case 'query_collection': {
          const colName = String(args.collection ?? '').trim();
          const result = await db.collections.listRecords(colName, {
            workspaceId,
            search: typeof args.q === 'string' ? args.q : undefined,
            perPage: Math.min(50, Math.max(1, Number(args.limit) || 20)),
            principal,
          });
          res.json({ tool: toolName, ...result });
          return;
        }
        case 'propose_diff': {
          // Always stages into agent_approvals for human review!
          const ws = await db.repository.findById(workspaceId);
          if (!ws) {
            res.status(404).json({ error: 'Workspace not found.' });
            return;
          }
          const targetId = String(args.targetKnowledgeId ?? '').trim();
          const targetPage = ws.knowledge.find((k) => k.id === targetId);
          if (!targetPage) {
            res.status(404).json({ error: `Target knowledge page "${targetId}" not found.` });
            return;
          }
          const title = String(args.title ?? '').trim() || `External MCP Proposal for ${targetPage.title}`;
          const proposedMarkdown = String(args.proposedMarkdown ?? '').trim();
          const rationale = String(args.rationale ?? '').trim() || 'Proposed via MCP Tool Bridge.';
          if (!proposedMarkdown) {
            res.status(400).json({ error: 'proposedMarkdown is required.' });
            return;
          }
          const afterSnapshot = `${targetPage.content.trim()}\n\n### ${title}\n${proposedMarkdown}`;
          const diff = computeLineDiff(targetPage.content, afterSnapshot);
          const now = new Date().toISOString();
          const approval = await db.collections.createRecord(
            'agent_approvals',
            {
              agentId: ws.agents[0]?.id ?? 'agt-mcp',
              agentName: `MCP:${principal.actor}`,
              title,
              actionType: 'append_knowledge',
              targetKnowledgeId: targetPage.id,
              proposedRelation: 'informs',
              proposedContent: proposedMarkdown,
              beforeSnapshot: targetPage.content,
              afterSnapshot,
              diffSummary: diff.summary,
              citedSourceIds: targetPage.sourceIds.slice(0, 3),
              toolTrace: [{ tool: 'mcp:propose_diff', summary: `External call by ${principal.actor}` }],
              rationale,
              createdAt: now,
              status: 'pending',
            },
            { workspaceId, principal }
          );
          realtimeBroker.broadcast({
            type: 'record.created',
            collection: 'agent_approvals',
            recordId: String(approval.id),
            workspaceId,
            record: approval,
            actor: principal.actor,
          });
          res.status(201).json({
            tool: toolName,
            staged: true,
            requiresHumanApproval: true,
            diffSummary: diff.summary,
            approval,
          });
          return;
        }
        default:
          res.status(400).json({ error: `Unknown MCP tool "${toolName}".` });
          return;
      }
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // ============================================================================
  // AGENT API KEYS LIFECYCLE (/api/api-keys)
  // ============================================================================

  app.get('/api/api-keys', async (req, res) => {
    const principal = await resolvePrincipal(req, db);
    if (!principal) {
      res.status(401).json({ error: 'Invalid or revoked API key.' });
      return;
    }
    try {
      const keys = await db.apiKeys.listKeys(principal);
      res.json({ keys });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.post('/api/api-keys', async (req, res) => {
    const principal = await resolvePrincipal(req, db);
    if (!principal) {
      res.status(401).json({ error: 'Invalid or revoked API key.' });
      return;
    }
    try {
      const result = await db.apiKeys.mintKey(
        {
          name: req.body?.name,
          role: req.body?.role,
          scopes: req.body?.scopes,
          workspaceId: isValidWorkspaceId(req.body?.workspaceId) ? req.body.workspaceId : null,
        },
        principal
      );
      realtimeBroker.broadcast({
        type: 'record.created',
        collection: '_api_keys',
        recordId: result.record.id,
        workspaceId: result.record.workspaceId,
        actor: principal.actor,
      });
      res.status(201).json(result);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.post('/api/api-keys/:id/revoke', async (req, res) => {
    const principal = await resolvePrincipal(req, db);
    if (!principal) {
      res.status(401).json({ error: 'Invalid or revoked API key.' });
      return;
    }
    const { id } = req.params;
    if (!isValidRecordId(id)) {
      res.status(400).json({ error: 'Invalid API key identifier.' });
      return;
    }
    try {
      const record = await db.apiKeys.revokeKey(id, principal);
      realtimeBroker.broadcast({
        type: 'record.updated',
        collection: '_api_keys',
        recordId: record.id,
        workspaceId: record.workspaceId,
        actor: principal.actor,
      });
      res.json({ record });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // ============================================================================
  // POCKETBASE-STYLE DYNAMIC COLLECTION REGISTRY, RUNTIME BUILDER & CRUD API
  // ============================================================================

  app.get('/api/collections', async (req, res) => {
    const principal = await resolvePrincipal(req, db);
    if (!principal) {
      res.status(401).json({ error: 'Invalid or revoked API key.' });
      return;
    }
    const rawWs = typeof req.query.workspaceId === 'string' ? req.query.workspaceId : undefined;
    const workspaceId = rawWs && isValidWorkspaceId(rawWs) ? rawWs : undefined;
    try {
      const collections = await db.collections.listCollections(workspaceId);
      res.json({ collections, principal: { role: principal.role, actor: principal.actor, source: principal.source } });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.post('/api/collections', async (req, res) => {
    const principal = await resolvePrincipal(req, db);
    if (!principal) {
      res.status(401).json({ error: 'Invalid or revoked API key.' });
      return;
    }
    try {
      const manifest = await db.collections.createCustomCollection(req.body, principal);
      realtimeBroker.broadcast({
        type: 'collection.created',
        collection: manifest.name,
        actor: principal.actor,
      });
      res.status(201).json({ manifest });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.patch('/api/collections/:name', async (req, res) => {
    const principal = await resolvePrincipal(req, db);
    if (!principal) {
      res.status(401).json({ error: 'Invalid or revoked API key.' });
      return;
    }
    try {
      const manifest = await db.collections.updateCustomCollection(req.params.name, req.body, principal);
      realtimeBroker.broadcast({
        type: 'collection.updated',
        collection: manifest.name,
        actor: principal.actor,
      });
      res.json({ manifest });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.delete('/api/collections/:name', async (req, res) => {
    const principal = await resolvePrincipal(req, db);
    if (!principal) {
      res.status(401).json({ error: 'Invalid or revoked API key.' });
      return;
    }
    try {
      const result = await db.collections.deleteCustomCollection(req.params.name, principal);
      realtimeBroker.broadcast({
        type: 'collection.deleted',
        collection: req.params.name,
        actor: principal.actor,
      });
      res.json(result);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.patch('/api/collections/:name/rules', async (req, res) => {
    const principal = await resolvePrincipal(req, db);
    if (!principal) {
      res.status(401).json({ error: 'Invalid or revoked API key.' });
      return;
    }
    try {
      const rules = await db.collections.updateCollectionRules(req.params.name, req.body?.rules ?? req.body, principal);
      realtimeBroker.broadcast({
        type: 'collection.updated',
        collection: req.params.name,
        actor: principal.actor,
      });
      res.json({ collection: req.params.name, rules });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.get('/api/collections/:name/export', async (req, res) => {
    const principal = await resolvePrincipal(req, db);
    if (!principal) {
      res.status(401).json({ error: 'Invalid or revoked API key.' });
      return;
    }
    const rawWs = typeof req.query.workspaceId === 'string' ? req.query.workspaceId : undefined;
    const workspaceId = rawWs && isValidWorkspaceId(rawWs) ? rawWs : undefined;
    try {
      const snapshot = await db.collections.exportCollectionSnapshot(req.params.name, {
        workspaceId,
        principal,
      });
      res.json(snapshot);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.post('/api/collections/:name/import', async (req, res) => {
    const principal = await resolvePrincipal(req, db);
    if (!principal) {
      res.status(401).json({ error: 'Invalid or revoked API key.' });
      return;
    }
    const rawWs =
      typeof req.body?.workspaceId === 'string'
        ? req.body.workspaceId
        : typeof req.query.workspaceId === 'string'
          ? req.query.workspaceId
          : undefined;
    const workspaceId = rawWs && isValidWorkspaceId(rawWs) ? rawWs : undefined;
    try {
      const result = await db.collections.importCollectionSnapshot(req.params.name, req.body?.items, {
        workspaceId,
        principal,
      });
      realtimeBroker.broadcast({
        type: 'record.created',
        collection: req.params.name,
        workspaceId: workspaceId ?? null,
        actor: principal.actor,
      });
      res.status(201).json(result);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.get('/api/collections/:name/records', async (req, res) => {
    const principal = await resolvePrincipal(req, db);
    if (!principal) {
      res.status(401).json({ error: 'Invalid or revoked API key.' });
      return;
    }
    const { name } = req.params;
    const rawWs = typeof req.query.workspaceId === 'string' ? req.query.workspaceId : undefined;
    const workspaceId = rawWs && isValidWorkspaceId(rawWs) ? rawWs : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search.slice(0, 200) : undefined;
    const sortField = typeof req.query.sort === 'string' ? req.query.sort : undefined;
    const sortDir = req.query.dir === 'ASC' || req.query.dir === 'DESC' ? req.query.dir : undefined;
    const page = typeof req.query.page === 'string' ? Number(req.query.page) : 1;
    const perPage = typeof req.query.perPage === 'string' ? Number(req.query.perPage) : 50;
    const expand =
      typeof req.query.expand === 'string'
        ? req.query.expand
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, 8)
        : undefined;

    const filters: Record<string, string> = {};
    for (const [k, v] of Object.entries(req.query)) {
      if (k.startsWith('filter_') && typeof v === 'string' && v.trim()) {
        filters[k.slice('filter_'.length)] = v.trim();
      }
    }

    try {
      const result = await db.collections.listRecords(name, {
        workspaceId,
        search,
        filters,
        sortField,
        sortDir,
        page,
        perPage,
        expand,
        principal,
      });
      res.json(result);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.get('/api/collections/:name/records/:id', async (req, res) => {
    const principal = await resolvePrincipal(req, db);
    if (!principal) {
      res.status(401).json({ error: 'Invalid or revoked API key.' });
      return;
    }
    const { name, id } = req.params;
    if (!isValidRecordId(id)) {
      res.status(400).json({ error: 'Invalid record identifier.' });
      return;
    }
    const rawWs = typeof req.query.workspaceId === 'string' ? req.query.workspaceId : undefined;
    const workspaceId = rawWs && isValidWorkspaceId(rawWs) ? rawWs : undefined;
    const expand =
      typeof req.query.expand === 'string'
        ? req.query.expand.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 8)
        : undefined;
    try {
      const record = await db.collections.getRecord(name, id, workspaceId, { expand, principal });
      res.json({ record });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.post('/api/collections/:name/records', async (req, res) => {
    const principal = await resolvePrincipal(req, db);
    if (!principal) {
      res.status(401).json({ error: 'Invalid or revoked API key.' });
      return;
    }
    const { name } = req.params;
    const rawWs =
      typeof req.body?.workspaceId === 'string'
        ? req.body.workspaceId
        : typeof req.query.workspaceId === 'string'
          ? req.query.workspaceId
          : undefined;
    const workspaceId = rawWs && isValidWorkspaceId(rawWs) ? rawWs : undefined;

    try {
      const record = await db.collections.createRecord(name, req.body?.data ?? req.body, {
        workspaceId,
        principal,
      });
      realtimeBroker.broadcast({
        type: 'record.created',
        collection: name,
        recordId: String(record.id),
        workspaceId: workspaceId ?? null,
        record,
        actor: principal.actor,
      });
      // Fire matching event-driven collection hooks asynchronously (non-blocking)
      void triggerCollectionHooks(db, name, 'record.created', record, workspaceId, principal);
      res.status(201).json({ record });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.patch('/api/collections/:name/records/:id', async (req, res) => {
    const principal = await resolvePrincipal(req, db);
    if (!principal) {
      res.status(401).json({ error: 'Invalid or revoked API key.' });
      return;
    }
    const { name, id } = req.params;
    if (!isValidRecordId(id)) {
      res.status(400).json({ error: 'Invalid record identifier.' });
      return;
    }
    const rawWs =
      typeof req.body?.workspaceId === 'string'
        ? req.body.workspaceId
        : typeof req.query.workspaceId === 'string'
          ? req.query.workspaceId
          : undefined;
    const workspaceId = rawWs && isValidWorkspaceId(rawWs) ? rawWs : undefined;

    try {
      const record = await db.collections.updateRecord(name, id, req.body?.data ?? req.body, {
        workspaceId,
        principal,
      });
      realtimeBroker.broadcast({
        type: 'record.updated',
        collection: name,
        recordId: String(record.id),
        workspaceId: workspaceId ?? null,
        record,
        actor: principal.actor,
      });
      void triggerCollectionHooks(db, name, 'record.updated', record, workspaceId, principal);
      res.json({ record });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.delete('/api/collections/:name/records/:id', async (req, res) => {
    const principal = await resolvePrincipal(req, db);
    if (!principal) {
      res.status(401).json({ error: 'Invalid or revoked API key.' });
      return;
    }
    const { name, id } = req.params;
    if (!isValidRecordId(id)) {
      res.status(400).json({ error: 'Invalid record identifier.' });
      return;
    }
    const rawWs = typeof req.query.workspaceId === 'string' ? req.query.workspaceId : undefined;
    const workspaceId = rawWs && isValidWorkspaceId(rawWs) ? rawWs : undefined;

    try {
      const result = await db.collections.deleteRecord(name, id, {
        workspaceId,
        principal,
      });
      realtimeBroker.broadcast({
        type: 'record.deleted',
        collection: name,
        recordId: id,
        workspaceId: workspaceId ?? null,
        actor: principal.actor,
      });
      res.json(result);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // ============================================================================
  // COMPOSITE WORKSPACE ROUTES + OBSIDIAN / MARKDOWN VAULT EXPORT & IMPORT
  // ============================================================================

  app.get('/api/workspaces', async (_req, res) => {
    try {
      const [workspaces, dbStats] = await Promise.all([
        db.repository.findAll(),
        db.repository.getStats(),
      ]);
      res.json({ workspaces, db: dbStats });
    } catch {
      res.status(500).json({ error: 'Failed to load workspaces from database.' });
    }
  });

  app.get('/api/workspaces/:id', async (req, res) => {
    const { id } = req.params;
    if (!isValidWorkspaceId(id)) {
      res.status(400).json({ error: 'Invalid workspace identifier.' });
      return;
    }
    try {
      const workspace = await db.repository.findById(id);
      if (!workspace) {
        res.status(404).json({ error: 'Workspace not found.' });
        return;
      }
      const embeddingCount = await db.embeddings.countWorkspaceEmbeddings(id);
      res.json({ workspace, embeddingCount });
    } catch {
      res.status(500).json({ error: 'Failed to load workspace.' });
    }
  });

  app.get('/api/workspaces/:id/vault-export', async (req, res) => {
    const { id } = req.params;
    if (!isValidWorkspaceId(id)) {
      res.status(400).json({ error: 'Invalid workspace identifier.' });
      return;
    }
    try {
      const workspace = await db.repository.findById(id);
      if (!workspace) {
        res.status(404).json({ error: 'Workspace not found.' });
        return;
      }
      const bundle = exportWorkspaceToMarkdownVault(workspace);
      res.json(bundle);
    } catch {
      res.status(500).json({ error: 'Failed to export Markdown vault.' });
    }
  });

  app.post('/api/workspaces/:id/vault-import', async (req, res) => {
    const principal = await resolvePrincipal(req, db);
    if (!principal) {
      res.status(401).json({ error: 'Invalid credentials.' });
      return;
    }
    const { id } = req.params;
    if (!isValidWorkspaceId(id)) {
      res.status(400).json({ error: 'Invalid workspace identifier.' });
      return;
    }
    const files = Array.isArray(req.body?.files) ? req.body.files : [];
    if (files.length === 0) {
      res.status(400).json({ error: 'Provide at least one Markdown file in "files".' });
      return;
    }

    try {
      const parsed = parseMarkdownVaultFiles(files.slice(0, 40));
      let imported = 0;
      const now = new Date().toISOString();
      for (const note of parsed) {
        await db.collections.createRecord(
          'knowledge',
          {
            title: note.title,
            slug: note.slug,
            category: note.category,
            verifiedStatus: note.verifiedStatus,
            summary: note.summary,
            content: note.content,
            tags: note.tags,
            favorite: false,
            updatedBy: `${principal.actor} (Vault Import)`,
            createdAt: now,
            updatedAt: now,
            claims: [],
            sourceIds: [],
            projectIds: [],
            versions: [
              {
                id: `ver-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                version: 'v1.0',
                timestamp: now,
                author: principal.actor,
                authorType: 'human',
                summary: 'Imported from Obsidian / Markdown Vault',
                contentSnapshot: note.content,
              },
            ],
          },
          { workspaceId: id, principal }
        );
        imported += 1;
      }
      realtimeBroker.broadcast({
        type: 'record.created',
        collection: 'knowledge',
        workspaceId: id,
        actor: principal.actor,
      });
      res.status(201).json({ imported, totalParsed: parsed.length });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  app.put('/api/workspaces/:id', async (req, res) => {
    const principal = await resolvePrincipal(req, db);
    if (!principal) {
      res.status(401).json({ error: 'Invalid or revoked API key.' });
      return;
    }
    if (principal.role === 'viewer') {
      res.status(403).json({ error: 'Role "viewer" is read-only and cannot persist workspace mutations.' });
      return;
    }
    const { id } = req.params;
    if (!isValidWorkspaceId(id)) {
      res.status(400).json({ error: 'Invalid workspace identifier.' });
      return;
    }
    const payload = req.body?.workspace;
    if (!isValidWorkspacePayload(payload) || payload.id !== id) {
      res.status(400).json({ error: 'Invalid workspace payload.' });
      return;
    }
    try {
      const saved = await db.repository.saveWorkspace(payload);
      res.json({ workspace: saved });
    } catch {
      res.status(500).json({ error: 'Failed to persist workspace update.' });
    }
  });

  app.post('/api/workspaces/:id/reset', async (req, res) => {
    const principal = await resolvePrincipal(req, db);
    if (!principal) {
      res.status(401).json({ error: 'Invalid or revoked API key.' });
      return;
    }
    if (principal.role !== 'owner') {
      res.status(403).json({ error: 'Only workspace owners can reset seed data.' });
      return;
    }
    const { id } = req.params;
    if (!isValidWorkspaceId(id)) {
      res.status(400).json({ error: 'Invalid workspace identifier.' });
      return;
    }
    try {
      const restored = await db.repository.resetWorkspace(id);
      if (!restored) {
        res.status(404).json({ error: 'Seed workspace not found.' });
        return;
      }
      realtimeBroker.broadcast({
        type: 'db.reset',
        collection: 'workspaces',
        workspaceId: id,
        actor: principal.actor,
      });
      res.json({ workspace: restored });
    } catch {
      res.status(500).json({ error: 'Failed to reset workspace from fake-db seed.' });
    }
  });

  app.post('/api/db/reset', async (req, res) => {
    const principal = await resolvePrincipal(req, db);
    if (!principal) {
      res.status(401).json({ error: 'Invalid or revoked API key.' });
      return;
    }
    if (principal.role !== 'owner') {
      res.status(403).json({ error: 'Only workspace owners can re-seed the database.' });
      return;
    }
    try {
      const workspaces = await db.repository.resetAll();
      const dbStats = await db.repository.getStats();
      realtimeBroker.broadcast({
        type: 'db.reset',
        collection: '_collections',
        workspaceId: null,
        actor: principal.actor,
      });
      res.json({ workspaces, db: dbStats });
    } catch {
      res.status(500).json({ error: 'Failed to re-seed fake-db.' });
    }
  });

  // ============================================================================
  // AI PROXY ROUTES: MULTIMODAL, VOICE, LIVE URL, EMBEDDINGS & MULTI-AGENT PLAYBOOK
  // ============================================================================

  app.post('/api/ai/extract', async (req, res) => {
    try {
      const extraction = await extractCapture({
        content: req.body?.content,
        sourceType: req.body?.sourceType,
        existingConcepts: req.body?.existingConcepts,
      });
      res.json({ extraction });
    } catch (err: unknown) {
      if (err instanceof AiConfigurationError) {
        res.status(503).json({ error: err.message, code: err.code });
        return;
      }
      const message = err instanceof Error ? err.message : 'Extraction request failed.';
      const status = message.includes('required') ? 400 : 502;
      res.status(status).json({ error: `AI extraction error: ${message}` });
    }
  });

  app.post('/api/ai/ingest-multimodal', largeBinaryJson, async (req, res) => {
    try {
      const extraction = await extractMultimodalCapture({
        mimeType: req.body?.mimeType,
        base64Data: req.body?.base64Data,
        fileName: req.body?.fileName,
        promptHint: req.body?.promptHint,
        existingConcepts: req.body?.existingConcepts,
      });
      res.json({ extraction });
    } catch (err: unknown) {
      if (err instanceof AiConfigurationError) {
        res.status(503).json({ error: err.message, code: err.code });
        return;
      }
      const message = err instanceof Error ? err.message : 'Multimodal extraction failed.';
      const status = message.includes('Unsupported') || message.includes('Invalid') || message.includes('limit') ? 400 : 502;
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/ai/transcribe', largeBinaryJson, async (req, res) => {
    try {
      const result = await transcribeAudioCapture({
        mimeType: req.body?.mimeType,
        base64Data: req.body?.base64Data,
      });
      res.json(result);
    } catch (err: unknown) {
      if (err instanceof AiConfigurationError) {
        res.status(503).json({ error: err.message, code: err.code });
        return;
      }
      const message = err instanceof Error ? err.message : 'Audio transcription failed.';
      const status = message.includes('Unsupported') || message.includes('Invalid') || message.includes('limit') ? 400 : 502;
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/ai/ingest-url', async (req, res) => {
    try {
      const extraction = await extractLiveUrlCapture({
        url: String(req.body?.url ?? ''),
        existingConcepts: req.body?.existingConcepts,
      });
      res.json({ extraction });
    } catch (err: unknown) {
      if (err instanceof AiConfigurationError) {
        res.status(503).json({ error: err.message, code: err.code });
        return;
      }
      const message = err instanceof Error ? err.message : 'URL ingestion failed.';
      const status =
        message.includes('Invalid URL') || message.includes('blocked') || message.includes('Only public')
          ? 400
          : 502;
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/ai/reindex-embeddings', async (req, res) => {
    const principal = await resolvePrincipal(req, db);
    if (!principal) {
      res.status(401).json({ error: 'Invalid credentials.' });
      return;
    }
    if (principal.role === 'viewer') {
      res.status(403).json({ error: 'Viewers cannot re-index semantic vectors.' });
      return;
    }
    const workspaceId = isValidWorkspaceId(req.body?.workspaceId) ? req.body.workspaceId : 'ws-foundry';
    const ws = await db.repository.findById(workspaceId);
    if (!ws) {
      res.status(404).json({ error: 'Workspace not found.' });
      return;
    }
    if (!isAiConfigured()) {
      res.status(503).json({
        error: 'Gemini API key is required for gemini-embedding-2 semantic indexing.',
        code: 'API_KEY_MISSING',
      });
      return;
    }

    try {
      const existing = await db.embeddings.getWorkspaceEmbeddings(ws.id);
      const targets: Array<{ itemId: string; kind: 'knowledge' | 'project' | 'source'; text: string }> = [
        ...ws.knowledge.map((k) => ({
          itemId: k.id,
          kind: 'knowledge' as const,
          text: `${k.title}\n${k.summary}\n${k.content.slice(0, 1400)}`,
        })),
        ...ws.projects.map((p) => ({
          itemId: p.id,
          kind: 'project' as const,
          text: `${p.name} (${p.code})\n${p.description}\n${p.currentState}`,
        })),
        ...ws.sources.map((s) => ({
          itemId: s.id,
          kind: 'source' as const,
          text: `${s.title}\n${s.excerpt}\n${s.rawContent.slice(0, 800)}`,
        })),
      ];

      const toStore: Array<{
        itemId: string;
        kind: 'knowledge' | 'project' | 'source';
        model: string;
        contentHash: string;
        vector: number[];
      }> = [];

      for (const item of targets.slice(0, 40)) {
        const contentHash = hashEmbeddingText(item.text);
        if (existing.get(item.itemId)?.contentHash === contentHash) continue;
        const vec = await embedTextVector(item.text);
        if (vec && vec.length > 0) {
          toStore.push({
            itemId: item.itemId,
            kind: item.kind,
            model: 'gemini-embedding-2',
            contentHash,
            vector: vec,
          });
        }
      }

      await db.embeddings.upsertEmbeddings(ws.id, toStore);
      const total = await db.embeddings.countWorkspaceEmbeddings(ws.id);
      res.json({ indexed: toStore.length, total, model: 'gemini-embedding-2' });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Semantic re-indexing failed.';
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/ai/ask', async (req, res) => {
    try {
      let snippets: string[] = Array.isArray(req.body?.contextSnippets) ? req.body.contextSnippets : [];
      let hits: unknown[] = [];
      let usedSemanticVectors = false;

      if (isValidWorkspaceId(req.body?.workspaceId)) {
        const ws = await db.repository.findById(req.body.workspaceId);
        if (ws) {
          const questionText = String(req.body?.question ?? '');
          const vectorScores = await computeWorkspaceVectorScores(db, ws.id, questionText);
          usedSemanticVectors = Boolean(vectorScores && vectorScores.size > 0);
          const grounded = buildGroundedContextSnippets(ws, questionText, 10, vectorScores);
          snippets = grounded.snippets;
          hits = grounded.hits;
        }
      }

      const answer = await askCraftBrain({
        question: req.body?.question,
        contextSnippets: snippets,
      });
      res.json({ answer, hits, usedSemanticVectors });
    } catch (err: unknown) {
      if (err instanceof AiConfigurationError) {
        res.status(503).json({ error: err.message, code: err.code });
        return;
      }
      const message = err instanceof Error ? err.message : 'Ask CRAFT failed.';
      const status = message.includes('required') ? 400 : 502;
      res.status(status).json({ error: `Ask CRAFT error: ${message}` });
    }
  });

  app.post('/api/ai/playbook-run', async (req, res) => {
    const principal = await resolvePrincipal(req, db);
    if (!principal) {
      res.status(401).json({ error: 'Invalid credentials.' });
      return;
    }
    if (principal.role === 'viewer') {
      res.status(403).json({ error: 'Role "viewer" cannot run Multi-Agent Playbooks.' });
      return;
    }
    const workspaceId = isValidWorkspaceId(req.body?.workspaceId) ? req.body.workspaceId : 'ws-foundry';
    const focusQuery = String(req.body?.focusQuery ?? '').trim() || 'Audit workspace claims & synthesize gaps';
    try {
      const ws = await db.repository.findById(workspaceId);
      if (!ws) {
        res.status(404).json({ error: 'Workspace not found.' });
        return;
      }
      const outcome = await executeAndPersistPlaybook(db, ws, focusQuery, principal);
      res.status(201).json(outcome);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Playbook execution failed.';
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/ai/agent-run', async (req, res) => {
    const principal = await resolvePrincipal(req, db);
    if (!principal) {
      res.status(401).json({ error: 'Invalid or revoked API key.' });
      return;
    }
    if (principal.role === 'viewer') {
      res.status(403).json({ error: 'Role "viewer" cannot trigger agent runs.' });
      return;
    }

    try {
      if (isValidWorkspaceId(req.body?.workspaceId) && typeof req.body?.agentId === 'string') {
        const ws = await db.repository.findById(req.body.workspaceId);
        if (!ws) {
          res.status(404).json({ error: 'Workspace not found.' });
          return;
        }
        const agent = ws.agents.find((a) => a.id === req.body.agentId);
        if (!agent) {
          res.status(404).json({ error: 'Agent profile not found.' });
          return;
        }

        const startedAt = new Date().toISOString();
        const proposal = await runGroundedAgentLoop({
          workspace: ws,
          agentName: agent.name,
          agentRole: agent.role,
          focusQuery: req.body?.focusQuery,
        });

        const targetPage =
          ws.knowledge.find((k) => k.id === proposal.targetKnowledgeId) ?? ws.knowledge[0];
        const diff = computeLineDiff(targetPage.content, proposal.proposedFullContent);
        const completedAt = new Date().toISOString();

        const runRecord = await db.collections.createRecord(
          'agent_runs',
          {
            agentId: agent.id,
            operation: proposal.operationSummary,
            targetLabel: targetPage.title,
            targetId: targetPage.id,
            status: 'waiting_for_review',
            startedAt,
            completedAt,
            readOps: proposal.readOps,
            writeOps: 1,
            contextTokens: Math.min(32000, proposal.proposedFullContent.length * 3),
            resultSummary: `${proposal.rationale} (${diff.summary})`,
          },
          { workspaceId: ws.id, principal, actor: agent.name }
        );

        const approvalRecord = await db.collections.createRecord(
          'agent_approvals',
          {
            agentId: agent.id,
            agentName: agent.name,
            title: proposal.proposalTitle,
            actionType: 'append_knowledge',
            targetKnowledgeId: targetPage.id,
            secondaryKnowledgeId: proposal.suggestedLinkTargetId ?? null,
            proposedRelation: proposal.suggestedLinkRelation,
            proposedContent: proposal.proposedNote,
            beforeSnapshot: targetPage.content,
            afterSnapshot: proposal.proposedFullContent,
            diffSummary: diff.summary,
            citedSourceIds: proposal.citedSourceIds,
            toolTrace: proposal.toolTrace,
            rationale: proposal.rationale,
            createdAt: completedAt,
            status: 'pending',
          },
          { workspaceId: ws.id, principal, actor: agent.name }
        );

        await db.collections.updateRecord(
          'agents',
          agent.id,
          {
            status: 'waiting_for_review',
            currentOperation: proposal.operationSummary,
            readOpsTotal: agent.readOpsTotal + proposal.readOps,
            lastUpdate: completedAt,
          },
          { workspaceId: ws.id, principal, actor: agent.name }
        );

        const activityRecord = await db.collections.createRecord(
          'activity',
          {
            timestamp: completedAt,
            type: 'agent_action',
            actorName: agent.name,
            actorType: 'agent',
            summary: `Staged diff proposal "${proposal.proposalTitle}" (${diff.summary})`,
            detail: proposal.rationale,
            targetType: 'knowledge',
            targetId: targetPage.id,
            targetTitle: targetPage.title,
          },
          { workspaceId: ws.id, principal, actor: agent.name }
        );

        realtimeBroker.broadcast({
          type: 'record.created',
          collection: 'agent_approvals',
          recordId: String(approvalRecord.id),
          workspaceId: ws.id,
          record: approvalRecord,
          actor: agent.name,
        });
        realtimeBroker.broadcast({
          type: 'record.created',
          collection: 'agent_runs',
          recordId: String(runRecord.id),
          workspaceId: ws.id,
          record: runRecord,
          actor: agent.name,
        });
        realtimeBroker.broadcast({
          type: 'record.created',
          collection: 'activity',
          recordId: String(activityRecord.id),
          workspaceId: ws.id,
          record: activityRecord,
          actor: agent.name,
        });

        res.json({
          run: runRecord,
          approval: approvalRecord,
          toolTrace: proposal.toolTrace,
          diffSummary: diff.summary,
        });
        return;
      }

      const result = await runAgentAnalysis({
        agentName: req.body?.agentName,
        agentRole: req.body?.agentRole,
        targetSummary: req.body?.targetSummary,
      });
      res.json({ result });
    } catch (err: unknown) {
      if (err instanceof AiConfigurationError) {
        res.status(503).json({ error: err.message, code: err.code });
        return;
      }
      const message = err instanceof Error ? err.message : 'Agent run failed.';
      const status = message.includes('required') ? 400 : 502;
      res.status(status).json({ error: `Agent execution error: ${message}` });
    }
  });

  const ROOT_DIR = path.resolve(__dirname, '../../..');
  const distPath = path.join(ROOT_DIR, 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.join(distPath, 'index.html'));

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      configFile: path.join(ROOT_DIR, 'vite.config.ts'),
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `CRAFT v3 Megawave server listening on http://localhost:${PORT} (MikroORM ${db.mode} SQLite + Auth + Hooks + OpenAPI/MCP + SSE ready)`
    );
  });
}

startServer();
