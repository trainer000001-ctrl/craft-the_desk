export type NavSection =
  | 'desk'
  | 'inbox'
  | 'knowledge'
  | 'knowledge_detail'
  | 'projects'
  | 'graph'
  | 'sources'
  | 'agents'
  | 'activity'
  | 'collections'
  | 'design';

export type KnowledgeCategory =
  | 'concept'
  | 'entity'
  | 'person'
  | 'organization'
  | 'technology'
  | 'project'
  | 'research'
  | 'decision';

export type SourceType =
  | 'note'
  | 'document'
  | 'pdf'
  | 'website'
  | 'repository'
  | 'conversation'
  | 'research'
  | 'import';

export type IngestionStatus =
  | 'new'
  | 'processing'
  | 'ready_for_review'
  | 'needs_attention'
  | 'compiled'
  | 'failed';

export type EdgeRelationType =
  | 'supports'
  | 'contradicts'
  | 'implements'
  | 'references'
  | 'depends_on'
  | 'informs'
  | 'authored_by';

export type AgentStatusType =
  | 'idle'
  | 'working'
  | 'waiting_for_review'
  | 'completed'
  | 'failed';

export type GraphNodeKind = 'knowledge' | 'project' | 'source' | 'person' | 'decision';

export interface EvidenceClaim {
  id: string;
  statement: string;
  status: 'verified' | 'claim';
  sourceId?: string;
  updatedAt: string;
}

export interface KnowledgeVersion {
  id: string;
  version: string;
  timestamp: string;
  author: string;
  authorType: 'human' | 'agent';
  summary: string;
  contentSnapshot: string;
}

export interface KnowledgeItem {
  id: string;
  slug: string;
  title: string;
  category: KnowledgeCategory;
  summary: string;
  content: string; // Human-readable Markdown
  claims: EvidenceClaim[];
  sourceIds: string[];
  projectIds: string[];
  tags: string[];
  favorite: boolean;
  verifiedStatus: 'verified' | 'draft' | 'contested';
  createdAt: string;
  updatedAt: string;
  updatedBy: string;
  versions: KnowledgeVersion[];
}

export interface SourceItem {
  id: string;
  title: string;
  type: SourceType;
  origin: string; // URL, repo path, file name, or capture channel
  receivedAt: string;
  status: IngestionStatus;
  integrityHash: string;
  excerpt: string;
  rawContent: string;
  linkedKnowledgeIds: string[];
  extractionNotes: string;
}

export interface InboxItem {
  id: string;
  title: string;
  type: SourceType;
  origin: string;
  rawContent: string;
  receivedAt: string;
  status: IngestionStatus;
  suggestedCategory: KnowledgeCategory;
  aiSummary: string;
  extractedClaims: Array<{ statement: string; status: 'claim' | 'verified' }>;
  relatedKnowledgeIds: string[];
  duplicateWarning?: {
    existingKnowledgeId: string;
    existingTitle: string;
    reason: string;
  };
  conflictWarning?: string;
  errorMessage?: string;
}

export interface ProjectTask {
  id: string;
  title: string;
  status: 'open' | 'in_progress' | 'done';
  assignee: string;
  linkedKnowledgeId?: string;
}

export interface ProjectDecision {
  id: string;
  title: string;
  date: string;
  status: 'accepted' | 'proposed' | 'superseded';
  rationale: string;
  linkedKnowledgeId?: string;
}

export interface ProjectItem {
  id: string;
  code: string;
  name: string;
  description: string;
  status: 'active' | 'research' | 'review' | 'archived';
  lastActivityAt: string;
  goals: string[];
  currentState: string;
  architectureContext: string;
  decisions: ProjectDecision[];
  tasks: ProjectTask[];
  knowledgeIds: string[];
  sourceIds: string[];
  dependencies: string[];
  risks: Array<{ id: string; title: string; severity: 'high' | 'medium' | 'low'; mitigation: string }>;
  agentContextNote: string;
}

export interface GraphEdge {
  id: string;
  sourceId: string;
  sourceKind: GraphNodeKind;
  targetId: string;
  targetKind: GraphNodeKind;
  relation: EdgeRelationType;
  evidenceNote: string;
  createdAt: string;
}

export interface AgentRun {
  id: string;
  agentId: string;
  operation: string;
  targetLabel: string;
  targetId?: string;
  status: AgentStatusType;
  startedAt: string;
  completedAt?: string;
  readOps: number;
  writeOps: number;
  contextTokens: number;
  resultSummary: string;
  errorDetail?: string;
}

export type CraftRole = 'owner' | 'editor' | 'agent' | 'viewer';

export interface CraftPrincipal {
  role: CraftRole;
  actor: string;
  source: 'role_context' | 'api_key' | 'session';
  userId?: string;
  email?: string;
  apiKeyId?: string;
  scopes?: string[];
  workspaceId?: string | null;
}

export interface AuthUserRecord {
  id: string;
  email: string;
  displayName: string;
  role: CraftRole;
  createdAt: string;
  lastLoginAt: string | null;
}

export type HookTriggerEvent = 'record.created' | 'record.updated';
export type HookActionType = 'run_multi_agent_pipeline' | 'flag_health_audit';

export interface CollectionHookRecord {
  id: string;
  name: string;
  collectionName: string;
  triggerEvent: HookTriggerEvent;
  actionType: HookActionType;
  targetPrompt: string;
  enabled: boolean;
  workspaceId: string | null;
  runCount: number;
  lastTriggeredAt: string | null;
  createdAt: string;
}

export type KnowledgeHealthIssueKind =
  | 'orphan_page'
  | 'unresolved_wikilink'
  | 'unverified_claim'
  | 'stale_draft'
  | 'potential_contradiction';

export interface KnowledgeHealthIssue {
  id: string;
  kind: KnowledgeHealthIssueKind;
  severity: 'high' | 'medium' | 'low';
  title: string;
  detail: string;
  pageId: string;
  pageTitle: string;
  secondaryPageId?: string;
  secondaryPageTitle?: string;
  missingWikilinkTitle?: string;
}

export interface KnowledgeHealthReport {
  score: number; // 0 - 100
  totalPages: number;
  verifiedRatio: number; // 0 - 100
  orphanCount: number;
  unresolvedLinkCount: number;
  unverifiedClaimCount: number;
  contradictionCount: number;
  staleDraftCount: number;
  issues: KnowledgeHealthIssue[];
}

export interface PipelineStageTrace {
  stage: 'researcher' | 'critic' | 'synthesizer';
  agentName: string;
  summary: string;
  findings: string[];
  durationMs: number;
}

export interface MultiAgentPipelineResult {
  focusQuery: string;
  targetKnowledgeId: string;
  targetKnowledgeTitle: string;
  stages: PipelineStageTrace[];
  approvalId: string;
  diffSummary: string;
  citedSourceIds: string[];
}

export interface VaultFileEntry {
  path: string;
  title: string;
  category: KnowledgeCategory;
  markdown: string;
}

export interface VaultExportBundle {
  format: 'craft-obsidian-vault-v1';
  workspaceId: string;
  workspaceName: string;
  exportedAt: string;
  fileCount: number;
  files: VaultFileEntry[];
}

export interface McpToolDefinition {
  name: string;
  description: string;
  requiredScope: string;
  inputSchema: Record<string, unknown>;
}

export interface ApiKeyRecord {
  id: string;
  name: string;
  keyPrefix: string;
  role: CraftRole;
  scopes: string[];
  workspaceId: string | null;
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export interface RealtimeEvent {
  id: string;
  type:
    | 'connected'
    | 'record.created'
    | 'record.updated'
    | 'record.deleted'
    | 'collection.created'
    | 'collection.updated'
    | 'collection.deleted'
    | 'hook.triggered'
    | 'db.reset';
  collection: string;
  recordId?: string;
  workspaceId?: string | null;
  record?: Record<string, unknown>;
  actor: string;
  timestamp: string;
}

export interface AgentToolTraceStep {
  tool: string;
  summary: string;
}

export interface AgentApproval {
  id: string;
  agentId: string;
  agentName: string;
  title: string;
  actionType: 'append_knowledge' | 'create_link' | 'flag_conflict';
  targetKnowledgeId: string;
  secondaryKnowledgeId?: string;
  proposedRelation?: EdgeRelationType;
  proposedContent: string;
  beforeSnapshot?: string;
  afterSnapshot?: string;
  diffSummary?: string;
  citedSourceIds?: string[];
  toolTrace?: AgentToolTraceStep[];
  rationale: string;
  createdAt: string;
  status: 'pending' | 'approved' | 'rejected';
}

export interface AgentProfile {
  id: string;
  name: string;
  role: string;
  status: AgentStatusType;
  currentOperation: string;
  targetArea: string;
  lastUpdate: string;
  permissions: {
    readScopes: string[];
    writeScopes: string[];
    requiresHumanApproval: boolean;
  };
  readOpsTotal: number;
  writeOpsTotal: number;
  contextUsageLabel: string;
}

export interface ActivityEvent {
  id: string;
  timestamp: string;
  type:
    | 'knowledge_created'
    | 'knowledge_updated'
    | 'relationship_discovered'
    | 'source_indexed'
    | 'contradiction_detected'
    | 'project_updated'
    | 'decision_recorded'
    | 'agent_action'
    | 'human_approval';
  actorName: string;
  actorType: 'human' | 'agent';
  summary: string;
  detail: string;
  targetType: 'knowledge' | 'source' | 'project' | 'agent' | 'inbox';
  targetId: string;
  targetTitle: string;
  secondarySourceId?: string;
}

export interface WorkspaceData {
  id: string;
  name: string;
  descriptor: string;
  code: string;
  knowledge: KnowledgeItem[];
  sources: SourceItem[];
  inbox: InboxItem[];
  projects: ProjectItem[];
  edges: GraphEdge[];
  agents: AgentProfile[];
  agentRuns: AgentRun[];
  agentApprovals: AgentApproval[];
  activity: ActivityEvent[];
  recentIds: Array<{ type: 'knowledge' | 'project' | 'source'; id: string; title: string }>;
}

export interface InspectorTarget {
  kind: 'knowledge' | 'source' | 'project' | 'agent';
  id: string;
}
