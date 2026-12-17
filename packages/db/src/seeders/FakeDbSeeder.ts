import type { EntityManager } from '@mikro-orm/sqlite';
import { Seeder } from '@mikro-orm/seeder';
import type { WorkspaceData } from '@craft/types';
import {
  ALL_COLLECTION_MANIFESTS,
  MANIFEST_SCHEMA_VERSION,
} from '@craft/manifest';
import { cloneSeedWorkspaces, getSeedWorkspaceById } from '@craft/fake-db';
import {
  ActivityEntity,
  AgentApprovalEntity,
  AgentEntity,
  AgentRunEntity,
  GraphEdgeEntity,
  InboxEntity,
  KnowledgeEntity,
  ProjectEntity,
  SourceEntity,
  SystemAuditLogEntity,
  SystemCollectionEntity,
  SystemHookEntity,
  SystemMigrationEntity,
  SystemSettingEntity,
  WorkspaceEntity,
  compositePk,
} from '../entities';

function computeManifestChecksum(): string {
  const sig = ALL_COLLECTION_MANIFESTS.map(
    (m) => `${m.name}:${m.tableName}:${m.fields.map((f) => `${f.name}:${f.type}`).join(',')}`
  ).join('|');
  let hash = 2166136261;
  for (let i = 0; i < sig.length; i += 1) {
    hash ^= sig.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `mfn-${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export function insertSystemCollections(em: EntityManager): void {
  const now = new Date().toISOString();

  for (const manifest of ALL_COLLECTION_MANIFESTS) {
    em.create(SystemCollectionEntity, {
      id: `col-${manifest.name}`,
      name: manifest.name,
      label: manifest.label,
      kind: manifest.kind,
      isCustom: false,
      tableName: manifest.tableName,
      fieldCount: manifest.fields.length,
      workspaceScoped: manifest.workspaceScoped,
      description: manifest.description,
      schemaJson: manifest.fields,
      rulesJson: manifest.rules,
      updatedAt: now,
    });
  }

  em.create(SystemMigrationEntity, {
    id: `mig-${MANIFEST_SCHEMA_VERSION}`,
    version: MANIFEST_SCHEMA_VERSION,
    name: 'init_craft_v2_persistent_collections_policy_and_api_keys',
    checksum: computeManifestChecksum(),
    appliedAt: now,
  });

  const defaultSettings = [
    {
      id: 'set-db-mode',
      key: 'db.driver',
      category: 'database',
      valueJson: { engine: 'mikro-orm', driver: 'sqlite-persistent', seeder: 'FakeDbSeeder' },
      description: 'Active MikroORM storage driver and fake-db seeding strategy.',
    },
    {
      id: 'set-manifest-ssot',
      key: 'manifest.contract',
      category: 'manifest',
      valueJson: { version: MANIFEST_SCHEMA_VERSION, collections: ALL_COLLECTION_MANIFESTS.length, runtimeBuilder: true },
      description: 'Single-source Native Manifest Registry compiling ORM, policy, validation, and UI.',
    },
    {
      id: 'set-workspace-default',
      key: 'workspace.defaultId',
      category: 'workspace',
      valueJson: { workspaceId: 'ws-foundry', requireHumanApproval: true, realtimeSse: true },
      description: 'Default workspace, realtime SSE sync, and ADR-014 human-gated agent policy.',
    },
  ];

  for (const setting of defaultSettings) {
    em.create(SystemSettingEntity, {
      ...setting,
      updatedAt: now,
    });
  }

  em.create(SystemHookEntity, {
    id: 'hook-inbox-playbook',
    name: 'Auto-Triaging Multi-Agent Playbook',
    collectionName: 'inbox',
    triggerEvent: 'record.created',
    actionType: 'run_multi_agent_pipeline',
    targetPrompt:
      'Run Researcher -> Critic -> Synthesizer against newly captured Inbox evidence and stage a verified Markdown diff approval.',
    enabled: true,
    workspaceId: null,
    runCount: 2,
    lastTriggeredAt: now,
    createdAt: now,
  });

  em.create(SystemHookEntity, {
    id: 'hook-source-contradiction',
    name: 'Source Provenance Contradiction Radar',
    collectionName: 'sources',
    triggerEvent: 'record.created',
    actionType: 'flag_health_audit',
    targetPrompt:
      'Cross-check newly archived Source excerpts for metric divergences or unresolved claims across canonical Knowledge.',
    enabled: true,
    workspaceId: null,
    runCount: 1,
    lastTriggeredAt: now,
    createdAt: now,
  });

  em.create(SystemAuditLogEntity, {
    id: `aud-seed-${Date.now()}`,
    timestamp: now,
    action: 'seed',
    collectionName: '_collections',
    recordId: MANIFEST_SCHEMA_VERSION,
    actor: 'FakeDbSeeder',
    workspaceId: null,
    summary: `Bootstrapped ${ALL_COLLECTION_MANIFESTS.length} system & domain collections into MikroORM SQLite.`,
    metadataJson: { checksum: computeManifestChecksum() },
  });
}

export function insertWorkspaceEntities(
  em: EntityManager,
  ws: WorkspaceData,
  sortOrder: number
): void {
  const now = new Date().toISOString();

  em.create(WorkspaceEntity, {
    id: ws.id,
    name: ws.name,
    descriptor: ws.descriptor,
    code: ws.code,
    recentIds: ws.recentIds,
    sortOrder,
    updatedAt: now,
  });

  ws.knowledge.forEach((k, index) => {
    em.create(KnowledgeEntity, {
      pk: compositePk(ws.id, k.id),
      workspaceId: ws.id,
      itemId: k.id,
      sortOrder: index,
      slug: k.slug,
      title: k.title,
      category: k.category,
      summary: k.summary,
      content: k.content,
      claims: k.claims,
      sourceIds: k.sourceIds,
      projectIds: k.projectIds,
      tags: k.tags,
      favorite: k.favorite,
      verifiedStatus: k.verifiedStatus,
      createdAt: k.createdAt,
      updatedAt: k.updatedAt,
      updatedBy: k.updatedBy,
      versions: k.versions,
    });
  });

  ws.projects.forEach((p, index) => {
    em.create(ProjectEntity, {
      pk: compositePk(ws.id, p.id),
      workspaceId: ws.id,
      itemId: p.id,
      sortOrder: index,
      code: p.code,
      name: p.name,
      description: p.description,
      status: p.status,
      lastActivityAt: p.lastActivityAt,
      goals: p.goals,
      currentState: p.currentState,
      architectureContext: p.architectureContext,
      decisions: p.decisions,
      tasks: p.tasks,
      knowledgeIds: p.knowledgeIds,
      sourceIds: p.sourceIds,
      dependencies: p.dependencies,
      risks: p.risks,
      agentContextNote: p.agentContextNote,
    });
  });

  ws.sources.forEach((s, index) => {
    em.create(SourceEntity, {
      pk: compositePk(ws.id, s.id),
      workspaceId: ws.id,
      itemId: s.id,
      sortOrder: index,
      title: s.title,
      type: s.type,
      origin: s.origin,
      receivedAt: s.receivedAt,
      status: s.status,
      integrityHash: s.integrityHash,
      excerpt: s.excerpt,
      rawContent: s.rawContent,
      linkedKnowledgeIds: s.linkedKnowledgeIds,
      extractionNotes: s.extractionNotes,
    });
  });

  ws.inbox.forEach((i, index) => {
    em.create(InboxEntity, {
      pk: compositePk(ws.id, i.id),
      workspaceId: ws.id,
      itemId: i.id,
      sortOrder: index,
      title: i.title,
      type: i.type,
      origin: i.origin,
      receivedAt: i.receivedAt,
      status: i.status,
      rawContent: i.rawContent,
      aiSummary: i.aiSummary,
      suggestedCategory: i.suggestedCategory,
      extractedClaims: i.extractedClaims,
      relatedKnowledgeIds: i.relatedKnowledgeIds,
      duplicateWarning: i.duplicateWarning,
      conflictWarning: i.conflictWarning,
      errorMessage: i.errorMessage,
    });
  });

  ws.edges.forEach((e, index) => {
    em.create(GraphEdgeEntity, {
      pk: compositePk(ws.id, e.id),
      workspaceId: ws.id,
      itemId: e.id,
      sortOrder: index,
      sourceId: e.sourceId,
      sourceKind: e.sourceKind,
      targetId: e.targetId,
      targetKind: e.targetKind,
      relation: e.relation,
      evidenceNote: e.evidenceNote,
      createdAt: e.createdAt,
    });
  });

  ws.agents.forEach((a, index) => {
    em.create(AgentEntity, {
      pk: compositePk(ws.id, a.id),
      workspaceId: ws.id,
      itemId: a.id,
      sortOrder: index,
      name: a.name,
      role: a.role,
      status: a.status,
      currentOperation: a.currentOperation,
      targetArea: a.targetArea,
      lastUpdate: a.lastUpdate,
      permissions: a.permissions,
      readOpsTotal: a.readOpsTotal,
      writeOpsTotal: a.writeOpsTotal,
      contextUsageLabel: a.contextUsageLabel,
    });
  });

  ws.agentRuns.forEach((r, index) => {
    em.create(AgentRunEntity, {
      pk: compositePk(ws.id, r.id),
      workspaceId: ws.id,
      itemId: r.id,
      sortOrder: index,
      agentId: r.agentId,
      operation: r.operation,
      targetLabel: r.targetLabel,
      targetId: r.targetId,
      status: r.status,
      startedAt: r.startedAt,
      completedAt: r.completedAt,
      readOps: r.readOps,
      writeOps: r.writeOps,
      contextTokens: r.contextTokens,
      resultSummary: r.resultSummary,
      errorDetail: r.errorDetail,
    });
  });

  ws.agentApprovals.forEach((ap, index) => {
    const targetKnowledge = ws.knowledge.find((k) => k.id === ap.targetKnowledgeId);
    const beforeSnapshot = ap.beforeSnapshot ?? targetKnowledge?.content ?? '';
    const afterSnapshot =
      ap.afterSnapshot ??
      (beforeSnapshot
        ? `${beforeSnapshot}\n\n### Agent Proposal (${ap.agentName})\n${ap.proposedContent}`
        : ap.proposedContent);
    const addedLineCount = Math.max(1, ap.proposedContent.split('\n').length + 2);
    em.create(AgentApprovalEntity, {
      pk: compositePk(ws.id, ap.id),
      workspaceId: ws.id,
      itemId: ap.id,
      sortOrder: index,
      agentId: ap.agentId,
      agentName: ap.agentName,
      title: ap.title,
      actionType: ap.actionType,
      targetKnowledgeId: ap.targetKnowledgeId,
      secondaryKnowledgeId: ap.secondaryKnowledgeId,
      proposedRelation: ap.proposedRelation,
      proposedContent: ap.proposedContent,
      beforeSnapshot,
      afterSnapshot,
      diffSummary: ap.diffSummary ?? `+${addedLineCount} / -0 lines`,
      citedSourceIds: ap.citedSourceIds ?? targetKnowledge?.sourceIds ?? [],
      toolTrace: ap.toolTrace ?? [
        { tool: 'search_hybrid_knowledge', summary: `Ranked context for "${ap.title}"` },
        { tool: 'read_knowledge_page', summary: `Inspected "${targetKnowledge?.title ?? ap.targetKnowledgeId}"` },
      ],
      rationale: ap.rationale,
      createdAt: ap.createdAt,
      status: ap.status,
    });
  });

  ws.activity.forEach((ev, index) => {
    em.create(ActivityEntity, {
      pk: compositePk(ws.id, ev.id),
      workspaceId: ws.id,
      itemId: ev.id,
      sortOrder: index,
      timestamp: ev.timestamp,
      type: ev.type,
      actorName: ev.actorName,
      actorType: ev.actorType,
      summary: ev.summary,
      detail: ev.detail,
      targetType: ev.targetType,
      targetId: ev.targetId,
      targetTitle: ev.targetTitle,
      secondarySourceId: ev.secondarySourceId,
    });
  });
}

export class FakeDbSeeder extends Seeder {
  async run(em: EntityManager): Promise<void> {
    insertSystemCollections(em);
    const seeds = cloneSeedWorkspaces();
    seeds.forEach((ws, idx) => {
      insertWorkspaceEntities(em, ws, idx);
    });
  }
}

export function getSeedForWorkspace(workspaceId: string): {
  workspace: WorkspaceData;
  sortOrder: number;
} | null {
  const all = cloneSeedWorkspaces();
  const idx = all.findIndex((ws) => ws.id === workspaceId);
  if (idx === -1) {
    const single = getSeedWorkspaceById(workspaceId);
    return single ? { workspace: single, sortOrder: 0 } : null;
  }
  return { workspace: all[idx], sortOrder: idx };
}
