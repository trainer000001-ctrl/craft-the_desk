import type { EntityManager, MikroORM } from '@mikro-orm/sqlite';
import type { CraftDbStats, WorkspaceData } from '@craft/types';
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
  WorkspaceEntity,
} from '../entities';
import {
  FakeDbSeeder,
  getSeedForWorkspace,
  insertWorkspaceEntities,
} from '../seeders/FakeDbSeeder';

export class WorkspaceRepository {
  constructor(
    private readonly orm: MikroORM,
    private readonly dbMode: 'memory' | 'file',
    private seededAt: string
  ) {}

  private async hydrateWorkspace(em: EntityManager, row: Record<string, any>): Promise<WorkspaceData> {
    const workspaceId = row.id;
    const [
      knowledgeRows,
      projectRows,
      sourceRows,
      inboxRows,
      edgeRows,
      agentRows,
      runRows,
      approvalRows,
      activityRows,
    ] = await Promise.all([
      em.find(KnowledgeEntity, { workspaceId }, { orderBy: { sortOrder: 'ASC' } }),
      em.find(ProjectEntity, { workspaceId }, { orderBy: { sortOrder: 'ASC' } }),
      em.find(SourceEntity, { workspaceId }, { orderBy: { sortOrder: 'ASC' } }),
      em.find(InboxEntity, { workspaceId }, { orderBy: { sortOrder: 'ASC' } }),
      em.find(GraphEdgeEntity, { workspaceId }, { orderBy: { sortOrder: 'ASC' } }),
      em.find(AgentEntity, { workspaceId }, { orderBy: { sortOrder: 'ASC' } }),
      em.find(AgentRunEntity, { workspaceId }, { orderBy: { sortOrder: 'ASC' } }),
      em.find(AgentApprovalEntity, { workspaceId }, { orderBy: { sortOrder: 'ASC' } }),
      em.find(ActivityEntity, { workspaceId }, { orderBy: { sortOrder: 'ASC' } }),
    ]);

    return {
      id: row.id,
      name: row.name,
      descriptor: row.descriptor,
      code: row.code,
      recentIds: row.recentIds ?? [],
      knowledge: knowledgeRows.map((k) => ({
        id: k.itemId,
        slug: k.slug,
        title: k.title,
        category: k.category,
        summary: k.summary,
        content: k.content,
        claims: k.claims ?? [],
        sourceIds: k.sourceIds ?? [],
        projectIds: k.projectIds ?? [],
        tags: k.tags ?? [],
        favorite: Boolean(k.favorite),
        verifiedStatus: k.verifiedStatus,
        createdAt: k.createdAt,
        updatedAt: k.updatedAt,
        updatedBy: k.updatedBy,
        versions: k.versions ?? [],
      })),
      projects: projectRows.map((p) => ({
        id: p.itemId,
        code: p.code,
        name: p.name,
        description: p.description,
        status: p.status,
        lastActivityAt: p.lastActivityAt,
        goals: p.goals ?? [],
        currentState: p.currentState,
        architectureContext: p.architectureContext,
        decisions: p.decisions ?? [],
        tasks: p.tasks ?? [],
        knowledgeIds: p.knowledgeIds ?? [],
        sourceIds: p.sourceIds ?? [],
        dependencies: p.dependencies ?? [],
        risks: p.risks ?? [],
        agentContextNote: p.agentContextNote,
      })),
      sources: sourceRows.map((s) => ({
        id: s.itemId,
        title: s.title,
        type: s.type,
        origin: s.origin,
        receivedAt: s.receivedAt,
        status: s.status,
        integrityHash: s.integrityHash,
        excerpt: s.excerpt,
        rawContent: s.rawContent,
        linkedKnowledgeIds: s.linkedKnowledgeIds ?? [],
        extractionNotes: s.extractionNotes,
      })),
      inbox: inboxRows.map((i) => ({
        id: i.itemId,
        title: i.title,
        type: i.type,
        origin: i.origin,
        receivedAt: i.receivedAt,
        status: i.status,
        rawContent: i.rawContent,
        aiSummary: i.aiSummary,
        suggestedCategory: i.suggestedCategory,
        extractedClaims: i.extractedClaims ?? [],
        relatedKnowledgeIds: i.relatedKnowledgeIds ?? [],
        duplicateWarning: i.duplicateWarning ?? undefined,
        conflictWarning: i.conflictWarning ?? undefined,
        errorMessage: i.errorMessage ?? undefined,
      })),
      edges: edgeRows.map((e) => ({
        id: e.itemId,
        sourceId: e.sourceId,
        sourceKind: e.sourceKind,
        targetId: e.targetId,
        targetKind: e.targetKind,
        relation: e.relation,
        evidenceNote: e.evidenceNote,
        createdAt: e.createdAt,
      })),
      agents: agentRows.map((a) => ({
        id: a.itemId,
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
      })),
      agentRuns: runRows.map((r) => ({
        id: r.itemId,
        agentId: r.agentId,
        operation: r.operation,
        targetLabel: r.targetLabel,
        targetId: r.targetId ?? undefined,
        status: r.status,
        startedAt: r.startedAt,
        completedAt: r.completedAt ?? undefined,
        readOps: r.readOps,
        writeOps: r.writeOps,
        contextTokens: r.contextTokens,
        resultSummary: r.resultSummary,
        errorDetail: r.errorDetail ?? undefined,
      })),
      agentApprovals: approvalRows.map((ap) => ({
        id: ap.itemId,
        agentId: ap.agentId,
        agentName: ap.agentName,
        title: ap.title,
        actionType: ap.actionType,
        targetKnowledgeId: ap.targetKnowledgeId,
        secondaryKnowledgeId: ap.secondaryKnowledgeId ?? undefined,
        proposedRelation: ap.proposedRelation ?? undefined,
        proposedContent: ap.proposedContent,
        beforeSnapshot: ap.beforeSnapshot ?? undefined,
        afterSnapshot: ap.afterSnapshot ?? undefined,
        diffSummary: ap.diffSummary ?? undefined,
        citedSourceIds: ap.citedSourceIds ?? [],
        toolTrace: ap.toolTrace ?? [],
        rationale: ap.rationale,
        createdAt: ap.createdAt,
        status: ap.status,
      })),
      activity: activityRows.map((ev) => ({
        id: ev.itemId,
        timestamp: ev.timestamp,
        type: ev.type,
        actorName: ev.actorName,
        actorType: ev.actorType,
        summary: ev.summary,
        detail: ev.detail,
        targetType: ev.targetType,
        targetId: ev.targetId,
        targetTitle: ev.targetTitle,
        secondarySourceId: ev.secondarySourceId ?? undefined,
      })),
    };
  }

  async findAll(): Promise<WorkspaceData[]> {
    const em = this.orm.em.fork();
    const rows = await em.find(WorkspaceEntity, {}, { orderBy: { sortOrder: 'ASC' } });
    return Promise.all(rows.map((row) => this.hydrateWorkspace(em, row)));
  }

  async findById(workspaceId: string): Promise<WorkspaceData | null> {
    const em = this.orm.em.fork();
    const row = await em.findOne(WorkspaceEntity, { id: workspaceId });
    if (!row) return null;
    return this.hydrateWorkspace(em, row);
  }

  private async deleteWorkspaceGraph(em: EntityManager, workspaceId: string): Promise<void> {
    await em.nativeDelete(KnowledgeEntity, { workspaceId });
    await em.nativeDelete(ProjectEntity, { workspaceId });
    await em.nativeDelete(SourceEntity, { workspaceId });
    await em.nativeDelete(InboxEntity, { workspaceId });
    await em.nativeDelete(GraphEdgeEntity, { workspaceId });
    await em.nativeDelete(AgentEntity, { workspaceId });
    await em.nativeDelete(AgentRunEntity, { workspaceId });
    await em.nativeDelete(AgentApprovalEntity, { workspaceId });
    await em.nativeDelete(ActivityEntity, { workspaceId });
    await em.nativeDelete(WorkspaceEntity, { id: workspaceId });
  }

  async saveWorkspace(workspace: WorkspaceData): Promise<WorkspaceData> {
    const em = this.orm.em.fork();
    await em.transactional(async (tx) => {
      const existing = await tx.findOne(WorkspaceEntity, { id: workspace.id });
      const sortOrder = existing?.sortOrder ?? (await tx.count(WorkspaceEntity, {}));
      await this.deleteWorkspaceGraph(tx, workspace.id);
      tx.clear();
      insertWorkspaceEntities(tx, workspace, sortOrder);
      tx.create(SystemAuditLogEntity, {
        id: `aud-sync-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        timestamp: new Date().toISOString(),
        action: 'sync',
        collectionName: 'workspaces',
        recordId: workspace.id,
        actor: 'WorkspaceSync',
        workspaceId: workspace.id,
        summary: `Synced workspace "${workspace.name}" (${workspace.knowledge.length} knowledge, ${workspace.inbox.length} inbox).`,
        metadataJson: null,
      });
      await tx.flush();
    });
    const hydrated = await this.findById(workspace.id);
    if (!hydrated) {
      throw new Error(`Workspace "${workspace.id}" could not be reloaded after save.`);
    }
    return hydrated;
  }

  async resetWorkspace(workspaceId: string): Promise<WorkspaceData | null> {
    const seedEntry = getSeedForWorkspace(workspaceId);
    if (!seedEntry) return null;

    const em = this.orm.em.fork();
    await em.transactional(async (tx) => {
      await this.deleteWorkspaceGraph(tx, workspaceId);
      tx.clear();
      insertWorkspaceEntities(tx, seedEntry.workspace, seedEntry.sortOrder);
      tx.create(SystemAuditLogEntity, {
        id: `aud-rst-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        timestamp: new Date().toISOString(),
        action: 'reset',
        collectionName: 'workspaces',
        recordId: workspaceId,
        actor: 'FakeDbSeeder',
        workspaceId,
        summary: `Restored workspace "${seedEntry.workspace.name}" from fake-db seed.`,
        metadataJson: null,
      });
      await tx.flush();
    });
    return this.findById(workspaceId);
  }

  async resetAll(): Promise<WorkspaceData[]> {
    await this.orm.schema.clear();
    await this.orm.seeder.seed(FakeDbSeeder);
    this.seededAt = new Date().toISOString();
    return this.findAll();
  }

  async getStats(): Promise<CraftDbStats> {
    const em = this.orm.em.fork();
    const [
      workspaces,
      knowledge,
      projects,
      sources,
      inbox,
      edges,
      agents,
      agentRuns,
      agentApprovals,
      activity,
    ] = await Promise.all([
      em.count(WorkspaceEntity, {}),
      em.count(KnowledgeEntity, {}),
      em.count(ProjectEntity, {}),
      em.count(SourceEntity, {}),
      em.count(InboxEntity, {}),
      em.count(GraphEdgeEntity, {}),
      em.count(AgentEntity, {}),
      em.count(AgentRunEntity, {}),
      em.count(AgentApprovalEntity, {}),
      em.count(ActivityEntity, {}),
    ]);

    return {
      engine: 'mikro-orm',
      driver: 'sqlite-fake-db',
      mode: this.dbMode,
      seededAt: this.seededAt,
      counts: {
        workspaces,
        knowledge,
        projects,
        sources,
        inbox,
        edges,
        agents,
        agentRuns,
        agentApprovals,
        activity,
      },
    };
  }
}
