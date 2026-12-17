import type { NavSection } from '@craft/types';

export type FieldType =
  | 'string'
  | 'text'
  | 'markdown'
  | 'number'
  | 'boolean'
  | 'enum'
  | 'date'
  | 'relation'
  | 'string_array'
  | 'json';

export type FieldUiWidget =
  | 'text'
  | 'textarea'
  | 'markdown'
  | 'select'
  | 'toggle'
  | 'number'
  | 'date'
  | 'tags'
  | 'json'
  | 'relation'
  | 'status'
  | 'code';

export interface FieldUiMetadata {
  label: string;
  widget: FieldUiWidget;
  placeholder?: string;
  description?: string;
  showInTable?: boolean;
  showInInspector?: boolean;
  filterable?: boolean;
  sortable?: boolean;
  editable?: boolean;
  creatable?: boolean;
  align?: 'left' | 'right';
  monospace?: boolean;
  section?: string;
}

export interface FieldSpec {
  name: string;
  type: FieldType;
  required?: boolean;
  nullable?: boolean;
  indexed?: boolean;
  primary?: boolean;
  options?: readonly string[];
  relationCollection?: string;
  defaultValue?: unknown;
  maxLength?: number;
  ui: FieldUiMetadata;
}

export type CollectionKind = 'system' | 'domain' | 'custom';

export type CollectionPolicyRule =
  | 'public'
  | 'viewer_read'
  | 'workspace'
  | 'editor_write'
  | 'agent_propose'
  | 'owner_only'
  | 'system_only';

export type CollectionOperation = 'list' | 'view' | 'create' | 'update' | 'delete';

export interface CollectionAccessRules {
  list: CollectionPolicyRule;
  view: CollectionPolicyRule;
  create: CollectionPolicyRule;
  update: CollectionPolicyRule;
  delete: CollectionPolicyRule;
}

export interface CollectionManifest {
  name: string;
  tableName: string;
  entityName: string;
  label: string;
  singularLabel: string;
  kind: CollectionKind;
  isCustom?: boolean;
  workspaceScoped: boolean;
  description: string;
  primaryField: string;
  defaultSortField: string;
  defaultSortDirection: 'ASC' | 'DESC';
  searchFields: readonly string[];
  rules: CollectionAccessRules;
  fields: readonly FieldSpec[];
}

export type ScreenLayoutMode = 'dashboard' | 'collection_grid' | 'split_detail' | 'canvas' | 'explorer' | 'design_lab';

export interface ScreenManifest {
  id: NavSection;
  index: string;
  label: string;
  headline: string;
  subtitle: string;
  collectionName?: string;
  layoutMode: ScreenLayoutMode;
  commandHint: string;
  domainSlots: readonly string[];
  badgeSource?: 'inbox_pending' | 'agent_approvals' | 'collections_count';
  showInSidebar: boolean;
}

export function defineCollection<const T extends CollectionManifest>(spec: T): T {
  return spec;
}

export function defineScreen<const T extends ScreenManifest>(spec: T): T {
  return spec;
}
