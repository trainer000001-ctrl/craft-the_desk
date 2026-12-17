import { EntitySchema } from '@mikro-orm/core';
import {
  ALL_COLLECTION_MANIFESTS,
  type CollectionManifest,
  type FieldSpec,
} from '@craft/manifest';

function fieldTypeToOrmType(field: FieldSpec): string {
  switch (field.type) {
    case 'text':
    case 'markdown':
      return 'text';
    case 'number':
      return 'number';
    case 'boolean':
      return 'boolean';
    case 'string_array':
    case 'json':
      return 'json';
    case 'string':
    case 'enum':
    case 'date':
    case 'relation':
    default:
      return 'string';
  }
}

export function compileCollectionManifestToEntitySchema(
  manifest: CollectionManifest
): EntitySchema<any> {
  const properties: Record<string, any> = {};

  if (manifest.workspaceScoped) {
    properties.pk = { type: 'string', primary: true };
    properties.workspaceId = { type: 'string', index: true };
    properties.itemId = { type: 'string', index: true };
    properties.sortOrder = { type: 'number' };
  } else {
    properties.id = { type: 'string', primary: true };
  }

  for (const field of manifest.fields) {
    if (!manifest.workspaceScoped && field.name === 'id') continue;
    properties[field.name] = {
      type: fieldTypeToOrmType(field),
      nullable: field.nullable ? true : undefined,
      index: field.indexed ? true : undefined,
    };
  }

  // Keep salted password credentials strictly internal to ORM table (never exposed in manifest/UI/OpenAPI)
  if (manifest.name === '_users') {
    properties.passwordHash = { type: 'string' };
    properties.passwordSalt = { type: 'string' };
  }

  return new EntitySchema<any>({
    name: manifest.entityName,
    tableName: manifest.tableName,
    properties,
  });
}

// Internal backing table for user-defined Runtime Custom Collections (PocketBase-style)
export const CustomRecordEntity = new EntitySchema<any>({
  name: 'CustomRecordEntity',
  tableName: '_custom_records',
  properties: {
    pk: { type: 'string', primary: true },
    collectionName: { type: 'string', index: true },
    recordId: { type: 'string', index: true },
    workspaceId: { type: 'string', nullable: true, index: true },
    dataJson: { type: 'json' },
    createdAt: { type: 'string' },
    updatedAt: { type: 'string', index: true },
  },
});

// Internal session table storing SHA-256 hashed opaque Bearer tokens (never plaintext)
export const SystemSessionEntity = new EntitySchema<any>({
  name: 'SystemSessionEntity',
  tableName: '_sessions',
  properties: {
    id: { type: 'string', primary: true },
    userId: { type: 'string', index: true },
    tokenHash: { type: 'string', index: true },
    expiresAt: { type: 'string', index: true },
    createdAt: { type: 'string' },
  },
});

// Internal semantic vector cache table (gemini-embedding-2 vectors per workspace item)
export const VectorEmbeddingEntity = new EntitySchema<any>({
  name: 'VectorEmbeddingEntity',
  tableName: '_embeddings',
  properties: {
    pk: { type: 'string', primary: true },
    workspaceId: { type: 'string', index: true },
    itemId: { type: 'string', index: true },
    kind: { type: 'string' },
    model: { type: 'string' },
    contentHash: { type: 'string' },
    vectorJson: { type: 'json' },
    updatedAt: { type: 'string' },
  },
});

export const COMPILED_ENTITY_MAP = new Map<string, EntitySchema<any>>();

for (const manifest of ALL_COLLECTION_MANIFESTS) {
  COMPILED_ENTITY_MAP.set(manifest.name, compileCollectionManifestToEntitySchema(manifest));
}

export const CRAFT_ENTITIES = [
  ...Array.from(COMPILED_ENTITY_MAP.values()),
  CustomRecordEntity,
  SystemSessionEntity,
  VectorEmbeddingEntity,
];

export function getCompiledEntitySchema(collectionName: string): EntitySchema<any> {
  const schema = COMPILED_ENTITY_MAP.get(collectionName);
  if (!schema) {
    throw new Error(`Collection "${collectionName}" is not registered in @craft/manifest.`);
  }
  return schema;
}

export function compositePk(workspaceId: string, itemId: string): string {
  return `${workspaceId}::${itemId}`;
}
