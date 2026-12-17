import type { MikroORM } from '@mikro-orm/sqlite';
import type {
  CollectionHookRecord,
  CraftPrincipal,
  HookActionType,
  HookTriggerEvent,
} from '@craft/types';
import { SystemHookEntity } from '../entities';
import { CollectionAccessError, CollectionValidationError, appendAuditLog } from './CollectionRepository';

const ALLOWED_COLLECTIONS = new Set(['inbox', 'sources', 'knowledge']);
const ALLOWED_TRIGGERS = new Set<HookTriggerEvent>(['record.created', 'record.updated']);
const ALLOWED_ACTIONS = new Set<HookActionType>(['run_multi_agent_pipeline', 'flag_health_audit']);

function toHookRecord(row: Record<string, any>): CollectionHookRecord {
  return {
    id: String(row.id),
    name: String(row.name),
    collectionName: String(row.collectionName),
    triggerEvent: row.triggerEvent as HookTriggerEvent,
    actionType: row.actionType as HookActionType,
    targetPrompt: String(row.targetPrompt ?? ''),
    enabled: Boolean(row.enabled),
    workspaceId: row.workspaceId ? String(row.workspaceId) : null,
    runCount: Number(row.runCount ?? 0),
    lastTriggeredAt: row.lastTriggeredAt ? String(row.lastTriggeredAt) : null,
    createdAt: String(row.createdAt),
  };
}

export class HookRepository {
  constructor(private readonly orm: MikroORM) {}

  async listHooks(workspaceId?: string): Promise<CollectionHookRecord[]> {
    const em = this.orm.em.fork();
    const rows = await em.find(SystemHookEntity, {}, { orderBy: { createdAt: 'DESC' } });
    return rows
      .filter((r) => !workspaceId || !r.workspaceId || r.workspaceId === workspaceId)
      .map(toHookRecord);
  }

  async createHook(
    input: {
      name: string;
      collectionName: string;
      triggerEvent: HookTriggerEvent;
      actionType: HookActionType;
      targetPrompt: string;
      enabled?: boolean;
      workspaceId?: string | null;
    },
    principal: CraftPrincipal
  ): Promise<CollectionHookRecord> {
    if (principal.role !== 'owner' && principal.role !== 'editor') {
      throw new CollectionAccessError('Only owners or editors can create collection hooks.');
    }
    const name = String(input.name ?? '').trim();
    if (!name || name.length > 100) {
      throw new CollectionValidationError('Hook name is required (max 100 chars).', { name: 'Required.' });
    }
    if (!ALLOWED_COLLECTIONS.has(input.collectionName)) {
      throw new CollectionValidationError('Hooks are supported on inbox, sources, or knowledge.', {
        collectionName: 'Unsupported collection.',
      });
    }
    if (!ALLOWED_TRIGGERS.has(input.triggerEvent)) {
      throw new CollectionValidationError('Invalid trigger event.', { triggerEvent: 'Unsupported trigger.' });
    }
    if (!ALLOWED_ACTIONS.has(input.actionType)) {
      throw new CollectionValidationError('Invalid hook action.', { actionType: 'Unsupported action.' });
    }

    const now = new Date().toISOString();
    const id = `hook-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const em = this.orm.em.fork();
    const created = await em.transactional(async (tx) => {
      const row = tx.create(SystemHookEntity, {
        id,
        name,
        collectionName: input.collectionName,
        triggerEvent: input.triggerEvent,
        actionType: input.actionType,
        targetPrompt: String(input.targetPrompt ?? '').trim() || 'Audit and synthesize new evidence.',
        enabled: input.enabled ?? true,
        workspaceId: input.workspaceId ?? null,
        runCount: 0,
        lastTriggeredAt: null,
        createdAt: now,
      });
      await appendAuditLog(tx, {
        action: 'create',
        collectionName: '_hooks',
        recordId: id,
        actor: principal.actor,
        workspaceId: input.workspaceId ?? null,
        summary: `Created collection hook "${name}" on ${input.collectionName}:${input.triggerEvent}`,
      });
      await tx.flush();
      return row;
    });

    return toHookRecord(created);
  }

  async toggleHook(id: string, enabled: boolean, principal: CraftPrincipal): Promise<CollectionHookRecord> {
    if (principal.role !== 'owner' && principal.role !== 'editor') {
      throw new CollectionAccessError('Only owners or editors can toggle collection hooks.');
    }
    const em = this.orm.em.fork();
    const updated = await em.transactional(async (tx) => {
      const row = await tx.findOne(SystemHookEntity, { id });
      if (!row) {
        throw new CollectionValidationError(`Hook "${id}" not found.`, { id: 'Not found.' });
      }
      row.enabled = Boolean(enabled);
      await appendAuditLog(tx, {
        action: 'update',
        collectionName: '_hooks',
        recordId: id,
        actor: principal.actor,
        workspaceId: row.workspaceId ?? null,
        summary: `${enabled ? 'Enabled' : 'Paused'} collection hook "${row.name}"`,
      });
      await tx.flush();
      return row;
    });

    return toHookRecord(updated);
  }

  async deleteHook(id: string, principal: CraftPrincipal): Promise<void> {
    if (principal.role !== 'owner') {
      throw new CollectionAccessError('Only the workspace owner can delete collection hooks.');
    }
    const em = this.orm.em.fork();
    await em.transactional(async (tx) => {
      const row = await tx.findOne(SystemHookEntity, { id });
      if (!row) return;
      const name = String(row.name);
      tx.remove(row);
      await appendAuditLog(tx, {
        action: 'delete',
        collectionName: '_hooks',
        recordId: id,
        actor: principal.actor,
        workspaceId: row.workspaceId ?? null,
        summary: `Deleted collection hook "${name}"`,
      });
      await tx.flush();
    });
  }

  async findMatchingHooks(
    collectionName: string,
    triggerEvent: HookTriggerEvent,
    workspaceId?: string
  ): Promise<CollectionHookRecord[]> {
    const em = this.orm.em.fork();
    const rows = await em.find(SystemHookEntity, {
      collectionName,
      triggerEvent,
      enabled: true,
    });
    return rows
      .filter((r) => !r.workspaceId || !workspaceId || r.workspaceId === workspaceId)
      .map(toHookRecord);
  }

  async markHookTriggered(id: string): Promise<void> {
    const em = this.orm.em.fork();
    const row = await em.findOne(SystemHookEntity, { id });
    if (!row) return;
    row.runCount = Number(row.runCount ?? 0) + 1;
    row.lastTriggeredAt = new Date().toISOString();
    await em.flush();
  }
}
