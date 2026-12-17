import type { EntityManager, MikroORM } from '@mikro-orm/sqlite';
import type { CraftPrincipal } from '@craft/types';
import {
  ALL_COLLECTION_MANIFESTS,
  COLLECTION_MANIFEST_MAP,
  buildValidatedCustomManifest,
  createDefaultPrincipal,
  evaluateCollectionPolicy,
  isValidPolicyRule,
  validateCollectionRecord,
  type CollectionAccessRules,
  type CollectionManifest,
} from '@craft/manifest';
import {
  CustomRecordEntity,
  SystemAuditLogEntity,
  SystemCollectionEntity,
  compositePk,
  getCompiledEntitySchema,
} from '../entities';

export class CollectionAccessError extends Error {
  readonly status = 403;
  constructor(message: string) {
    super(message);
    this.name = 'CollectionAccessError';
  }
}

export class CollectionValidationError extends Error {
  readonly status = 400;
  readonly fieldErrors: Record<string, string>;
  constructor(message: string, fieldErrors: Record<string, string>) {
    super(message);
    this.name = 'CollectionValidationError';
    this.fieldErrors = fieldErrors;
  }
}

export class CollectionNotFoundError extends Error {
  readonly status = 404;
  constructor(message: string) {
    super(message);
    this.name = 'CollectionNotFoundError';
  }
}

export interface CollectionListSummary {
  name: string;
  label: string;
  singularLabel: string;
  kind: 'system' | 'domain' | 'custom';
  isCustom: boolean;
  tableName: string;
  workspaceScoped: boolean;
  description: string;
  primaryField: string;
  recordCount: number;
  fieldCount: number;
  rules: CollectionManifest['rules'];
  manifest: CollectionManifest;
}

export interface ListRecordsQuery {
  workspaceId?: string;
  search?: string;
  filters?: Record<string, string>;
  sortField?: string;
  sortDir?: 'ASC' | 'DESC';
  page?: number;
  perPage?: number;
  expand?: string[];
  principal?: CraftPrincipal;
}

const IMMUTABLE_SYSTEM_COLLECTIONS = new Set([
  '_collections',
  '_audit_logs',
  '_migrations',
  '_api_keys',
  '_users',
]);

function normalizeRow(manifest: CollectionManifest, row: Record<string, any>): Record<string, any> {
  if (manifest.isCustom) {
    const data = row.dataJson && typeof row.dataJson === 'object' ? row.dataJson : {};
    const out: Record<string, any> = {
      id: row.recordId,
    };
    if (manifest.workspaceScoped) {
      out.workspaceId = row.workspaceId ?? null;
    }
    for (const field of manifest.fields) {
      out[field.name] = field.name === 'updatedAt' ? row.updatedAt : data[field.name] ?? null;
    }
    return out;
  }

  const out: Record<string, any> = {
    id: manifest.workspaceScoped ? row.itemId : row.id,
  };
  if (manifest.workspaceScoped) {
    out.workspaceId = row.workspaceId;
  }
  for (const field of manifest.fields) {
    // Never expose raw keyHash from _api_keys
    if (manifest.name === '_api_keys' && field.name === 'keyHash') continue;
    out[field.name] = row[field.name] ?? null;
  }
  return out;
}

function hydrateCustomManifestFromRow(row: Record<string, any>): CollectionManifest {
  const fields = Array.isArray(row.schemaJson) ? row.schemaJson : [];
  const rules = (row.rulesJson && typeof row.rulesJson === 'object' ? row.rulesJson : {}) as CollectionAccessRules;
  const primaryField = fields[0]?.name ?? 'updatedAt';
  const searchFields = fields
    .filter((f: any) => ['string', 'text', 'markdown', 'enum'].includes(f?.type))
    .slice(0, 4)
    .map((f: any) => f.name);

  return {
    name: String(row.name),
    tableName: '_custom_records',
    entityName: `Custom_${String(row.name)}`,
    label: String(row.label ?? row.name),
    singularLabel: String(row.label ?? row.name).replace(/s$/i, '') || String(row.name),
    kind: 'custom',
    isCustom: true,
    workspaceScoped: Boolean(row.workspaceScoped),
    description: String(row.description ?? ''),
    primaryField,
    defaultSortField: 'updatedAt',
    defaultSortDirection: 'DESC',
    searchFields: searchFields.length > 0 ? searchFields : [primaryField],
    rules: {
      list: isValidPolicyRule(rules.list) ? rules.list : 'workspace',
      view: isValidPolicyRule(rules.view) ? rules.view : 'workspace',
      create: isValidPolicyRule(rules.create) ? rules.create : 'editor_write',
      update: isValidPolicyRule(rules.update) ? rules.update : 'editor_write',
      delete: isValidPolicyRule(rules.delete) ? rules.delete : 'owner_only',
    },
    fields,
  };
}

export async function appendAuditLog(
  em: EntityManager,
  entry: {
    action: 'seed' | 'create' | 'update' | 'delete' | 'reset' | 'sync';
    collectionName: string;
    recordId: string;
    actor: string;
    workspaceId?: string | null;
    summary: string;
    metadataJson?: Record<string, unknown> | null;
  }
): Promise<void> {
  em.create(SystemAuditLogEntity, {
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    action: entry.action,
    collectionName: entry.collectionName,
    recordId: entry.recordId,
    actor: entry.actor,
    workspaceId: entry.workspaceId ?? null,
    summary: entry.summary,
    metadataJson: entry.metadataJson ?? null,
  });
}

export class CollectionRepository {
  constructor(private readonly orm: MikroORM) {}

  async resolveManifest(name: string): Promise<CollectionManifest> {
    const em = this.orm.em.fork();
    const storedRow = await em.findOne(SystemCollectionEntity, { name });
    const builtIn = COLLECTION_MANIFEST_MAP.get(name);

    if (builtIn) {
      // Allow persisted policy rule overrides for non-immutable domain/settings collections
      if (
        storedRow &&
        !IMMUTABLE_SYSTEM_COLLECTIONS.has(builtIn.name) &&
        storedRow.rulesJson &&
        typeof storedRow.rulesJson === 'object'
      ) {
        return {
          ...builtIn,
          rules: {
            ...builtIn.rules,
            ...storedRow.rulesJson,
          },
        };
      }
      return builtIn;
    }

    if (storedRow && (storedRow.isCustom || storedRow.kind === 'custom')) {
      return hydrateCustomManifestFromRow(storedRow);
    }

    throw new CollectionNotFoundError(`Collection "${name}" is not registered.`);
  }

  async hasCollection(name: string): Promise<boolean> {
    if (COLLECTION_MANIFEST_MAP.has(name)) return true;
    const em = this.orm.em.fork();
    const count = await em.count(SystemCollectionEntity, { name });
    return count > 0;
  }

  private assertPolicy(
    manifest: CollectionManifest,
    operation: 'list' | 'view' | 'create' | 'update' | 'delete',
    principal?: CraftPrincipal
  ): CraftPrincipal {
    const resolved = principal ?? createDefaultPrincipal('owner', 'You');
    const decision = evaluateCollectionPolicy(manifest, operation, resolved);
    if (!decision.allowed) {
      throw new CollectionAccessError(decision.reason ?? 'Access denied by collection policy.');
    }
    return resolved;
  }

  async listCollections(workspaceId?: string): Promise<CollectionListSummary[]> {
    const em = this.orm.em.fork();
    const storedRows = await em.find(SystemCollectionEntity, {}, { orderBy: { name: 'ASC' } });
    const storedMap = new Map(storedRows.map((r) => [String(r.name), r]));

    const manifests: CollectionManifest[] = [];
    for (const builtIn of ALL_COLLECTION_MANIFESTS) {
      const stored = storedMap.get(builtIn.name);
      if (
        stored &&
        !IMMUTABLE_SYSTEM_COLLECTIONS.has(builtIn.name) &&
        stored.rulesJson &&
        typeof stored.rulesJson === 'object'
      ) {
        manifests.push({ ...builtIn, rules: { ...builtIn.rules, ...stored.rulesJson } });
      } else {
        manifests.push(builtIn);
      }
    }

    // Append custom runtime collections persisted in _collections
    for (const row of storedRows) {
      if ((row.isCustom || row.kind === 'custom') && !COLLECTION_MANIFEST_MAP.has(String(row.name))) {
        manifests.push(hydrateCustomManifestFromRow(row));
      }
    }

    return Promise.all(
      manifests.map(async (manifest) => {
        let recordCount = 0;
        if (manifest.isCustom) {
          const where: Record<string, unknown> = { collectionName: manifest.name };
          if (manifest.workspaceScoped && workspaceId) {
            where.workspaceId = workspaceId;
          }
          recordCount = await em.count(CustomRecordEntity, where);
        } else {
          const entity = getCompiledEntitySchema(manifest.name);
          const where = manifest.workspaceScoped && workspaceId ? { workspaceId } : {};
          recordCount = await em.count(entity, where);
        }

        return {
          name: manifest.name,
          label: manifest.label,
          singularLabel: manifest.singularLabel,
          kind: manifest.kind,
          isCustom: Boolean(manifest.isCustom),
          tableName: manifest.tableName,
          workspaceScoped: manifest.workspaceScoped,
          description: manifest.description,
          primaryField: manifest.primaryField,
          recordCount,
          fieldCount: manifest.fields.length,
          rules: manifest.rules,
          manifest,
        };
      })
    );
  }

  private async expandRelationsOnRecords(
    em: EntityManager,
    manifest: CollectionManifest,
    items: Record<string, any>[],
    expandFields: string[],
    workspaceId?: string
  ): Promise<Record<string, any>[]> {
    if (expandFields.length === 0 || items.length === 0) return items;

    const validExpandSpecs = manifest.fields.filter(
      (f) => expandFields.includes(f.name) && f.relationCollection
    );
    if (validExpandSpecs.length === 0) return items;

    // Resolve lookup maps per target relation collection
    const targetLookups = new Map<string, Map<string, { id: string; label: string; collection: string }>>();
    for (const spec of validExpandSpecs) {
      const targetName = spec.relationCollection!;
      if (targetLookups.has(targetName)) continue;

      try {
        const targetManifest = await this.resolveManifest(targetName);
        const lookup = new Map<string, { id: string; label: string; collection: string }>();
        if (targetManifest.isCustom) {
          const where: Record<string, unknown> = { collectionName: targetName };
          if (targetManifest.workspaceScoped && workspaceId) where.workspaceId = workspaceId;
          const rows = await em.find(CustomRecordEntity, where);
          for (const row of rows) {
            const norm = normalizeRow(targetManifest, row);
            lookup.set(String(norm.id), {
              id: String(norm.id),
              label: String(norm[targetManifest.primaryField] ?? norm.id),
              collection: targetName,
            });
          }
        } else {
          const entity = getCompiledEntitySchema(targetName);
          const where = targetManifest.workspaceScoped && workspaceId ? { workspaceId } : {};
          const rows = await em.find(entity, where);
          for (const row of rows) {
            const norm = normalizeRow(targetManifest, row);
            lookup.set(String(norm.id), {
              id: String(norm.id),
              label: String(norm[targetManifest.primaryField] ?? norm.id),
              collection: targetName,
            });
          }
        }
        targetLookups.set(targetName, lookup);
      } catch {
        // Skip unresolved relation target
      }
    }

    return items.map((item) => {
      const expanded: Record<string, unknown> = {};
      for (const spec of validExpandSpecs) {
        const lookup = targetLookups.get(spec.relationCollection!);
        if (!lookup) continue;
        const val = item[spec.name];
        if (typeof val === 'string' && lookup.has(val)) {
          expanded[spec.name] = lookup.get(val);
        } else if (Array.isArray(val)) {
          expanded[spec.name] = val
            .filter((v): v is string => typeof v === 'string')
            .map((v) => lookup.get(v))
            .filter(Boolean);
        }
      }
      return Object.keys(expanded).length > 0 ? { ...item, _expanded: expanded } : item;
    });
  }

  async listRecords(collectionName: string, query: ListRecordsQuery = {}) {
    const manifest = await this.resolveManifest(collectionName);
    this.assertPolicy(manifest, 'list', query.principal);
    const em = this.orm.em.fork();

    let normalized: Record<string, any>[] = [];

    if (manifest.isCustom) {
      const where: Record<string, unknown> = { collectionName: manifest.name };
      if (manifest.workspaceScoped && query.workspaceId) {
        where.workspaceId = query.workspaceId;
      }
      const rawRows = await em.find(CustomRecordEntity, where, { orderBy: { updatedAt: 'DESC' } });
      normalized = rawRows.map((r) => normalizeRow(manifest, r));

      if (query.filters) {
        for (const [key, val] of Object.entries(query.filters)) {
          if (!val || val === 'all') continue;
          const field = manifest.fields.find((f) => f.name === key && f.ui.filterable);
          if (field) {
            normalized = normalized.filter((row) => String(row[key] ?? '') === val);
          }
        }
      }

      const sortField =
        query.sortField && manifest.fields.some((f) => f.name === query.sortField)
          ? query.sortField
          : manifest.defaultSortField;
      const sortDir = query.sortDir === 'ASC' || query.sortDir === 'DESC' ? query.sortDir : manifest.defaultSortDirection;
      normalized.sort((a, b) => {
        const cmp = String(a[sortField] ?? '').localeCompare(String(b[sortField] ?? ''));
        return sortDir === 'ASC' ? cmp : -cmp;
      });
    } else {
      const entity = getCompiledEntitySchema(manifest.name);
      const where: Record<string, unknown> = {};
      if (manifest.workspaceScoped && query.workspaceId) {
        where.workspaceId = query.workspaceId;
      }
      if (query.filters) {
        for (const [key, val] of Object.entries(query.filters)) {
          if (!val || val === 'all') continue;
          const field = manifest.fields.find((f) => f.name === key && f.ui.filterable);
          if (field) {
            where[key] = val;
          }
        }
      }
      const allowedSort =
        query.sortField && manifest.fields.some((f) => f.name === query.sortField)
          ? query.sortField
          : manifest.defaultSortField;
      const sortDir = query.sortDir === 'ASC' || query.sortDir === 'DESC' ? query.sortDir : manifest.defaultSortDirection;

      const rawRows = await em.find(entity, where, {
        orderBy: { [allowedSort]: sortDir },
      });
      normalized = rawRows.map((r) => normalizeRow(manifest, r));
    }

    const search = query.search?.trim().toLowerCase();
    if (search) {
      normalized = normalized.filter((item) =>
        manifest.searchFields.some((fieldName) => {
          const val = item[fieldName];
          return typeof val === 'string' && val.toLowerCase().includes(search);
        }) || String(item.id).toLowerCase().includes(search)
      );
    }

    const page = Math.max(1, Number(query.page) || 1);
    const perPage = Math.min(100, Math.max(1, Number(query.perPage) || 50));
    const totalItems = normalized.length;
    const start = (page - 1) * perPage;
    let items = normalized.slice(start, start + perPage);

    if (query.expand && query.expand.length > 0) {
      items = await this.expandRelationsOnRecords(em, manifest, items, query.expand, query.workspaceId);
    }

    return {
      collection: manifest.name,
      page,
      perPage,
      totalItems,
      totalPages: Math.max(1, Math.ceil(totalItems / perPage)),
      items,
    };
  }

  async getRecord(
    collectionName: string,
    recordId: string,
    workspaceId?: string,
    opts: { expand?: string[]; principal?: CraftPrincipal } = {}
  ) {
    const manifest = await this.resolveManifest(collectionName);
    this.assertPolicy(manifest, 'view', opts.principal);
    const em = this.orm.em.fork();

    let row: Record<string, any> | null = null;
    if (manifest.isCustom) {
      const pk = compositePk(`${manifest.name}:${workspaceId ?? 'global'}`, recordId);
      row = await em.findOne(
        CustomRecordEntity,
        workspaceId ? { pk } : { collectionName: manifest.name, recordId }
      );
    } else {
      const entity = getCompiledEntitySchema(manifest.name);
      row = manifest.workspaceScoped
        ? await em.findOne(entity, workspaceId ? { pk: compositePk(workspaceId, recordId) } : { itemId: recordId })
        : await em.findOne(entity, { id: recordId });
    }

    if (!row) {
      throw new CollectionNotFoundError(`Record "${recordId}" not found in "${collectionName}".`);
    }

    let normalized = normalizeRow(manifest, row);
    if (opts.expand && opts.expand.length > 0) {
      const [expanded] = await this.expandRelationsOnRecords(em, manifest, [normalized], opts.expand, workspaceId);
      normalized = expanded;
    }
    return normalized;
  }

  async createRecord(
    collectionName: string,
    payload: unknown,
    opts: { workspaceId?: string; actor?: string; principal?: CraftPrincipal } = {}
  ) {
    const manifest = await this.resolveManifest(collectionName);
    const principal = this.assertPolicy(manifest, 'create', opts.principal);
    const actor = opts.actor ?? principal.actor;

    const validation = validateCollectionRecord(manifest, payload, 'create');
    if (!validation.valid) {
      throw new CollectionValidationError('Record failed manifest validation.', validation.errors);
    }

    if (manifest.workspaceScoped && !opts.workspaceId) {
      throw new CollectionValidationError('Workspace scope is required for this collection.', {
        workspaceId: 'Workspace ID is required.',
      });
    }

    const em = this.orm.em.fork();
    const recordId =
      typeof validation.data.id === 'string'
        ? validation.data.id
        : `${manifest.name.slice(0, 3)}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;

    const rowData: Record<string, unknown> = { ...validation.data };
    delete rowData.id;

    if (manifest.isCustom) {
      const now = new Date().toISOString();
      const wsId = manifest.workspaceScoped ? opts.workspaceId! : null;
      const pk = compositePk(`${manifest.name}:${wsId ?? 'global'}`, recordId);

      const created = await em.transactional(async (tx) => {
        const ent = tx.create(CustomRecordEntity, {
          pk,
          collectionName: manifest.name,
          recordId,
          workspaceId: wsId,
          dataJson: rowData,
          createdAt: now,
          updatedAt: now,
        });
        await appendAuditLog(tx, {
          action: 'create',
          collectionName: manifest.name,
          recordId,
          actor,
          workspaceId: wsId,
          summary: `Created ${manifest.singularLabel} "${String(rowData[manifest.primaryField] ?? recordId)}"`,
          metadataJson: { role: principal.role, custom: true },
        });
        await tx.flush();
        return ent;
      });

      return normalizeRow(manifest, created);
    }

    const entity = getCompiledEntitySchema(manifest.name);
    if (manifest.workspaceScoped) {
      const wsId = opts.workspaceId!;
      rowData.pk = compositePk(wsId, recordId);
      rowData.workspaceId = wsId;
      rowData.itemId = recordId;
      rowData.sortOrder = 0;
    } else {
      rowData.id = recordId;
    }

    const created = await em.transactional(async (tx) => {
      const ent = tx.create(entity, rowData);
      await appendAuditLog(tx, {
        action: 'create',
        collectionName: manifest.name,
        recordId,
        actor,
        workspaceId: opts.workspaceId ?? null,
        summary: `Created ${manifest.singularLabel} "${String(rowData[manifest.primaryField] ?? recordId)}"`,
        metadataJson: { role: principal.role },
      });
      await tx.flush();
      return ent;
    });

    return normalizeRow(manifest, created);
  }

  async updateRecord(
    collectionName: string,
    recordId: string,
    patch: unknown,
    opts: { workspaceId?: string; actor?: string; principal?: CraftPrincipal } = {}
  ) {
    const manifest = await this.resolveManifest(collectionName);
    const principal = this.assertPolicy(manifest, 'update', opts.principal);
    const actor = opts.actor ?? principal.actor;

    const validation = validateCollectionRecord(manifest, patch, 'update');
    if (!validation.valid) {
      throw new CollectionValidationError('Update failed manifest validation.', validation.errors);
    }

    const em = this.orm.em.fork();

    if (manifest.isCustom) {
      const now = new Date().toISOString();
      const updated = await em.transactional(async (tx) => {
        const pk = compositePk(`${manifest.name}:${opts.workspaceId ?? 'global'}`, recordId);
        const existing = await tx.findOne(
          CustomRecordEntity,
          opts.workspaceId ? { pk } : { collectionName: manifest.name, recordId }
        );
        if (!existing) {
          throw new CollectionNotFoundError(`Record "${recordId}" not found in "${collectionName}".`);
        }
        const merged = { ...(existing.dataJson ?? {}), ...validation.data };
        existing.dataJson = merged;
        existing.updatedAt = now;

        await appendAuditLog(tx, {
          action: 'update',
          collectionName: manifest.name,
          recordId,
          actor,
          workspaceId: existing.workspaceId ?? null,
          summary: `Updated ${manifest.singularLabel} "${String(merged[manifest.primaryField] ?? recordId)}"`,
          metadataJson: { updatedFields: Object.keys(validation.data), role: principal.role },
        });
        await tx.flush();
        return existing;
      });
      return normalizeRow(manifest, updated);
    }

    const entity = getCompiledEntitySchema(manifest.name);
    const updated = await em.transactional(async (tx) => {
      const existing = manifest.workspaceScoped
        ? await tx.findOne(entity, opts.workspaceId ? { pk: compositePk(opts.workspaceId, recordId) } : { itemId: recordId })
        : await tx.findOne(entity, { id: recordId });

      if (!existing) {
        throw new CollectionNotFoundError(`Record "${recordId}" not found in "${collectionName}".`);
      }

      for (const [k, v] of Object.entries(validation.data)) {
        existing[k] = v;
      }
      if (manifest.fields.some((f) => f.name === 'updatedAt')) {
        existing.updatedAt = new Date().toISOString();
      }

      await appendAuditLog(tx, {
        action: 'update',
        collectionName: manifest.name,
        recordId,
        actor,
        workspaceId: manifest.workspaceScoped ? existing.workspaceId : null,
        summary: `Updated ${manifest.singularLabel} "${String(existing[manifest.primaryField] ?? recordId)}"`,
        metadataJson: { updatedFields: Object.keys(validation.data), role: principal.role },
      });

      await tx.flush();
      return existing;
    });

    return normalizeRow(manifest, updated);
  }

  async deleteRecord(
    collectionName: string,
    recordId: string,
    opts: { workspaceId?: string; actor?: string; principal?: CraftPrincipal } = {}
  ): Promise<{ deleted: true; id: string }> {
    const manifest = await this.resolveManifest(collectionName);
    const principal = this.assertPolicy(manifest, 'delete', opts.principal);
    const actor = opts.actor ?? principal.actor;
    const em = this.orm.em.fork();

    if (manifest.isCustom) {
      await em.transactional(async (tx) => {
        const pk = compositePk(`${manifest.name}:${opts.workspaceId ?? 'global'}`, recordId);
        const existing = await tx.findOne(
          CustomRecordEntity,
          opts.workspaceId ? { pk } : { collectionName: manifest.name, recordId }
        );
        if (!existing) {
          throw new CollectionNotFoundError(`Record "${recordId}" not found in "${collectionName}".`);
        }
        const label = String(existing.dataJson?.[manifest.primaryField] ?? recordId);
        const wsId = existing.workspaceId ?? null;
        tx.remove(existing);
        await appendAuditLog(tx, {
          action: 'delete',
          collectionName: manifest.name,
          recordId,
          actor,
          workspaceId: wsId,
          summary: `Deleted ${manifest.singularLabel} "${label}"`,
          metadataJson: { role: principal.role },
        });
        await tx.flush();
      });
      return { deleted: true, id: recordId };
    }

    const entity = getCompiledEntitySchema(manifest.name);
    await em.transactional(async (tx) => {
      const existing = manifest.workspaceScoped
        ? await tx.findOne(entity, opts.workspaceId ? { pk: compositePk(opts.workspaceId, recordId) } : { itemId: recordId })
        : await tx.findOne(entity, { id: recordId });

      if (!existing) {
        throw new CollectionNotFoundError(`Record "${recordId}" not found in "${collectionName}".`);
      }

      const label = String(existing[manifest.primaryField] ?? recordId);
      const wsId = manifest.workspaceScoped ? existing.workspaceId : null;
      tx.remove(existing);

      await appendAuditLog(tx, {
        action: 'delete',
        collectionName: manifest.name,
        recordId,
        actor,
        workspaceId: wsId,
        summary: `Deleted ${manifest.singularLabel} "${label}"`,
        metadataJson: { role: principal.role },
      });
      await tx.flush();
    });

    return { deleted: true, id: recordId };
  }

  // ============================================================================
  // RUNTIME COLLECTION & FIELD BUILDER (POCKETBASE-STYLE)
  // ============================================================================

  async createCustomCollection(
    input: unknown,
    principal: CraftPrincipal = createDefaultPrincipal('owner', 'You')
  ): Promise<CollectionManifest> {
    if (principal.role !== 'owner') {
      throw new CollectionAccessError('Only the workspace owner can create runtime collections.');
    }

    const builtInNames = new Set(COLLECTION_MANIFEST_MAP.keys());
    const validated = buildValidatedCustomManifest(input, builtInNames);
    if (!validated.ok) {
      throw new CollectionValidationError(validated.error, validated.fieldErrors);
    }

    const manifest = validated.manifest;
    const em = this.orm.em.fork();
    const existing = await em.findOne(SystemCollectionEntity, { name: manifest.name });
    if (existing) {
      throw new CollectionValidationError(`Collection "${manifest.name}" already exists.`, {
        name: 'A collection with this slug already exists.',
      });
    }

    const now = new Date().toISOString();
    await em.transactional(async (tx) => {
      tx.create(SystemCollectionEntity, {
        id: `col-${manifest.name}`,
        name: manifest.name,
        label: manifest.label,
        kind: 'custom',
        isCustom: true,
        tableName: '_custom_records',
        fieldCount: manifest.fields.length,
        workspaceScoped: manifest.workspaceScoped,
        description: manifest.description,
        schemaJson: manifest.fields,
        rulesJson: manifest.rules,
        updatedAt: now,
      });
      await appendAuditLog(tx, {
        action: 'create',
        collectionName: '_collections',
        recordId: manifest.name,
        actor: principal.actor,
        workspaceId: null,
        summary: `Created custom runtime collection "${manifest.name}" (${manifest.fields.length} fields)`,
        metadataJson: { fields: manifest.fields.map((f) => f.name) },
      });
      await tx.flush();
    });

    return manifest;
  }

  async updateCustomCollection(
    name: string,
    input: unknown,
    principal: CraftPrincipal = createDefaultPrincipal('owner', 'You')
  ): Promise<CollectionManifest> {
    if (principal.role !== 'owner') {
      throw new CollectionAccessError('Only the workspace owner can modify runtime collection schemas.');
    }
    if (COLLECTION_MANIFEST_MAP.has(name)) {
      throw new CollectionAccessError(`Built-in collection "${name}" schema cannot be modified at runtime.`);
    }

    const em = this.orm.em.fork();
    const existing = await em.findOne(SystemCollectionEntity, { name });
    if (!existing) {
      throw new CollectionNotFoundError(`Custom collection "${name}" not found.`);
    }

    const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
    const validated = buildValidatedCustomManifest(
      { ...raw, name },
      new Set(COLLECTION_MANIFEST_MAP.keys())
    );
    if (!validated.ok) {
      throw new CollectionValidationError(validated.error, validated.fieldErrors);
    }

    const manifest = validated.manifest;
    const now = new Date().toISOString();
    await em.transactional(async (tx) => {
      const row = await tx.findOne(SystemCollectionEntity, { name });
      if (!row) throw new CollectionNotFoundError(`Custom collection "${name}" not found.`);
      row.label = manifest.label;
      row.description = manifest.description;
      row.workspaceScoped = manifest.workspaceScoped;
      row.fieldCount = manifest.fields.length;
      row.schemaJson = manifest.fields;
      row.rulesJson = manifest.rules;
      row.updatedAt = now;

      await appendAuditLog(tx, {
        action: 'update',
        collectionName: '_collections',
        recordId: name,
        actor: principal.actor,
        workspaceId: null,
        summary: `Updated custom collection "${name}" schema (${manifest.fields.length} fields)`,
        metadataJson: { fields: manifest.fields.map((f) => f.name) },
      });
      await tx.flush();
    });

    return manifest;
  }

  async deleteCustomCollection(
    name: string,
    principal: CraftPrincipal = createDefaultPrincipal('owner', 'You')
  ): Promise<{ deleted: true; name: string }> {
    if (principal.role !== 'owner') {
      throw new CollectionAccessError('Only the workspace owner can delete custom collections.');
    }
    if (COLLECTION_MANIFEST_MAP.has(name)) {
      throw new CollectionAccessError(`Built-in collection "${name}" cannot be deleted.`);
    }

    const em = this.orm.em.fork();
    await em.transactional(async (tx) => {
      const row = await tx.findOne(SystemCollectionEntity, { name });
      if (!row) {
        throw new CollectionNotFoundError(`Custom collection "${name}" not found.`);
      }
      await tx.nativeDelete(CustomRecordEntity, { collectionName: name });
      tx.remove(row);
      await appendAuditLog(tx, {
        action: 'delete',
        collectionName: '_collections',
        recordId: name,
        actor: principal.actor,
        workspaceId: null,
        summary: `Deleted custom collection "${name}" and its records`,
      });
      await tx.flush();
    });

    return { deleted: true, name };
  }

  async updateCollectionRules(
    collectionName: string,
    rulesPatch: Partial<CollectionAccessRules>,
    principal: CraftPrincipal = createDefaultPrincipal('owner', 'You')
  ): Promise<CollectionAccessRules> {
    if (principal.role !== 'owner') {
      throw new CollectionAccessError('Only the workspace owner can update collection access rules.');
    }
    if (IMMUTABLE_SYSTEM_COLLECTIONS.has(collectionName)) {
      throw new CollectionAccessError(`System ledger "${collectionName}" rules are immutable.`);
    }

    const manifest = await this.resolveManifest(collectionName);
    const nextRules: CollectionAccessRules = { ...manifest.rules };
    for (const op of ['list', 'view', 'create', 'update', 'delete'] as const) {
      const candidate = rulesPatch[op];
      if (candidate !== undefined) {
        if (!isValidPolicyRule(candidate)) {
          throw new CollectionValidationError(`Invalid policy rule "${String(candidate)}" for "${op}".`, {
            [op]: 'Unsupported policy rule.',
          });
        }
        nextRules[op] = candidate;
      }
    }

    const em = this.orm.em.fork();
    await em.transactional(async (tx) => {
      const row = await tx.findOne(SystemCollectionEntity, { name: collectionName });
      if (!row) {
        throw new CollectionNotFoundError(`Collection "${collectionName}" metadata not found.`);
      }
      row.rulesJson = nextRules;
      row.updatedAt = new Date().toISOString();
      await appendAuditLog(tx, {
        action: 'update',
        collectionName: '_collections',
        recordId: collectionName,
        actor: principal.actor,
        workspaceId: null,
        summary: `Updated access policy rules on "${collectionName}"`,
        metadataJson: { rules: nextRules },
      });
      await tx.flush();
    });

    return nextRules;
  }

  // ============================================================================
  // JSON SNAPSHOT EXPORT & IMPORT
  // ============================================================================

  async exportCollectionSnapshot(
    collectionName: string,
    opts: { workspaceId?: string; principal?: CraftPrincipal } = {}
  ) {
    const result = await this.listRecords(collectionName, {
      workspaceId: opts.workspaceId,
      perPage: 100,
      page: 1,
      principal: opts.principal,
    });
    return {
      collection: collectionName,
      workspaceId: opts.workspaceId ?? null,
      exportedAt: new Date().toISOString(),
      count: result.totalItems,
      items: result.items,
    };
  }

  async importCollectionSnapshot(
    collectionName: string,
    items: unknown,
    opts: { workspaceId?: string; principal?: CraftPrincipal } = {}
  ): Promise<{ imported: number; skipped: number }> {
    const manifest = await this.resolveManifest(collectionName);
    const principal = this.assertPolicy(manifest, 'create', opts.principal);

    if (!Array.isArray(items) || items.length === 0) {
      throw new CollectionValidationError('Snapshot must include a non-empty "items" array.', {
        items: 'Expected array of records.',
      });
    }

    let imported = 0;
    let skipped = 0;
    for (const rawItem of items.slice(0, 100)) {
      try {
        await this.createRecord(collectionName, rawItem, {
          workspaceId: opts.workspaceId,
          principal,
          actor: `${principal.actor} (Import)`,
        });
        imported += 1;
      } catch {
        skipped += 1;
      }
    }

    return { imported, skipped };
  }
}
