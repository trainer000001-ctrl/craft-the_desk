import { MikroORM } from '@mikro-orm/sqlite';
import { ALL_COLLECTION_MANIFESTS, MANIFEST_SCHEMA_VERSION } from '@craft/manifest';
import { createCraftOrmConfig, resolveDbName, type CraftOrmOptions } from './config';
import {
  SystemCollectionEntity,
  SystemHookEntity,
  SystemMigrationEntity,
  WorkspaceEntity,
} from './entities';
import { FakeDbSeeder } from './seeders/FakeDbSeeder';
import { WorkspaceRepository } from './repositories/WorkspaceRepository';
import { CollectionRepository } from './repositories/CollectionRepository';
import { ApiKeyRepository } from './repositories/ApiKeyRepository';
import { AuthRepository } from './repositories/AuthRepository';
import { HookRepository } from './repositories/HookRepository';
import { EmbeddingRepository } from './repositories/EmbeddingRepository';

export interface CraftDbInstance {
  orm: MikroORM;
  repository: WorkspaceRepository;
  collections: CollectionRepository;
  apiKeys: ApiKeyRepository;
  auth: AuthRepository;
  hooks: HookRepository;
  embeddings: EmbeddingRepository;
  mode: 'memory' | 'file';
  dbPath: string;
  close: () => Promise<void>;
}

async function syncMissingBuiltInSystemMetadata(orm: MikroORM): Promise<void> {
  const em = orm.em.fork();
  const now = new Date().toISOString();
  let changed = false;

  for (const manifest of ALL_COLLECTION_MANIFESTS) {
    const existing = await em.findOne(SystemCollectionEntity, { name: manifest.name });
    if (!existing) {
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
      changed = true;
    } else if (existing.fieldCount !== manifest.fields.length) {
      existing.fieldCount = manifest.fields.length;
      existing.schemaJson = manifest.fields;
      existing.updatedAt = now;
      changed = true;
    }
  }

  const hookCount = await em.count(SystemHookEntity, {});
  if (hookCount === 0) {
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
    changed = true;
  }

  const mig = await em.findOne(SystemMigrationEntity, { version: MANIFEST_SCHEMA_VERSION });
  if (!mig) {
    em.create(SystemMigrationEntity, {
      id: `mig-${MANIFEST_SCHEMA_VERSION}`,
      version: MANIFEST_SCHEMA_VERSION,
      name: 'upgrade_craft_v3_megawave_auth_hooks_vectors_openapi_mcp',
      checksum: `v3-${ALL_COLLECTION_MANIFESTS.length}`,
      appliedAt: now,
    });
    changed = true;
  }

  if (changed) {
    await em.flush();
  }
}

export async function createCraftDb(
  options: CraftOrmOptions & { autoSeed?: boolean } = {}
): Promise<CraftDbInstance> {
  const dbName = resolveDbName(options.dbName);
  const mode: 'memory' | 'file' = dbName === ':memory:' ? 'memory' : 'file';
  const orm = await MikroORM.init(createCraftOrmConfig({ ...options, dbName }));

  if (mode === 'memory') {
    await orm.schema.create();
  } else {
    await orm.schema.update();
  }

  let seededAt = new Date().toISOString();
  const existingWorkspaces = await orm.em.fork().count(WorkspaceEntity, {});
  if ((options.autoSeed ?? true) && existingWorkspaces === 0) {
    await orm.seeder.seed(FakeDbSeeder);
    seededAt = new Date().toISOString();
  } else {
    await syncMissingBuiltInSystemMetadata(orm);
  }

  const repository = new WorkspaceRepository(orm, mode, seededAt);
  const collections = new CollectionRepository(orm);
  const apiKeys = new ApiKeyRepository(orm);
  const auth = new AuthRepository(orm);
  const hooks = new HookRepository(orm);
  const embeddings = new EmbeddingRepository(orm);

  return {
    orm,
    repository,
    collections,
    apiKeys,
    auth,
    hooks,
    embeddings,
    mode,
    dbPath: dbName,
    close: async () => {
      await orm.close(true);
    },
  };
}

let singletonPromise: Promise<CraftDbInstance> | null = null;

export function getCraftDb(): Promise<CraftDbInstance> {
  if (!singletonPromise) {
    singletonPromise = createCraftDb();
  }
  return singletonPromise;
}
