import {
  COMPILED_ENTITY_MAP,
  CRAFT_ENTITIES,
  CustomRecordEntity,
  SystemSessionEntity,
  VectorEmbeddingEntity,
  compileCollectionManifestToEntitySchema,
  compositePk,
  getCompiledEntitySchema,
} from './compiler';

export {
  COMPILED_ENTITY_MAP,
  CRAFT_ENTITIES,
  CustomRecordEntity,
  SystemSessionEntity,
  VectorEmbeddingEntity,
  compileCollectionManifestToEntitySchema,
  compositePk,
  getCompiledEntitySchema,
};

// Named compiled EntitySchema references (zero hand-duplicated schema definitions)
export const SystemCollectionEntity = getCompiledEntitySchema('_collections');
export const SystemAuditLogEntity = getCompiledEntitySchema('_audit_logs');
export const SystemMigrationEntity = getCompiledEntitySchema('_migrations');
export const SystemSettingEntity = getCompiledEntitySchema('_system_settings');
export const SystemApiKeyEntity = getCompiledEntitySchema('_api_keys');
export const SystemHookEntity = getCompiledEntitySchema('_hooks');
export const SystemUserEntity = getCompiledEntitySchema('_users');

export const WorkspaceEntity = getCompiledEntitySchema('workspaces');
export const KnowledgeEntity = getCompiledEntitySchema('knowledge');
export const ProjectEntity = getCompiledEntitySchema('projects');
export const SourceEntity = getCompiledEntitySchema('sources');
export const InboxEntity = getCompiledEntitySchema('inbox');
export const GraphEdgeEntity = getCompiledEntitySchema('edges');
export const AgentEntity = getCompiledEntitySchema('agents');
export const AgentRunEntity = getCompiledEntitySchema('agent_runs');
export const AgentApprovalEntity = getCompiledEntitySchema('agent_approvals');
export const ActivityEntity = getCompiledEntitySchema('activity');
