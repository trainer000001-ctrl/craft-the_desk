import crypto from 'crypto';
import type { MikroORM } from '@mikro-orm/sqlite';
import type { ApiKeyRecord, CraftPrincipal, CraftRole } from '@craft/types';
import { isValidCraftRole } from '@craft/manifest';
import { SystemApiKeyEntity, SystemAuditLogEntity } from '../entities';

export class ApiKeyAccessError extends Error {
  readonly status = 403;
  constructor(message: string) {
    super(message);
    this.name = 'ApiKeyAccessError';
  }
}

export class ApiKeyValidationError extends Error {
  readonly status = 400;
  constructor(message: string) {
    super(message);
    this.name = 'ApiKeyValidationError';
  }
}

function hashApiKey(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function sanitizeKeyRow(row: Record<string, any>): ApiKeyRecord {
  return {
    id: String(row.id),
    name: String(row.name),
    keyPrefix: String(row.keyPrefix),
    role: row.role as CraftRole,
    scopes: Array.isArray(row.scopes) ? row.scopes : [],
    workspaceId: row.workspaceId ?? null,
    lastUsedAt: row.lastUsedAt ?? null,
    revokedAt: row.revokedAt ?? null,
    createdAt: String(row.createdAt),
  };
}

export class ApiKeyRepository {
  constructor(private readonly orm: MikroORM) {}

  async listKeys(principal: CraftPrincipal): Promise<ApiKeyRecord[]> {
    if (principal.role !== 'owner') {
      throw new ApiKeyAccessError('Only the workspace owner can view API keys.');
    }
    const em = this.orm.em.fork();
    const rows = await em.find(SystemApiKeyEntity, {}, { orderBy: { createdAt: 'DESC' } });
    return rows.map(sanitizeKeyRow);
  }

  async mintKey(
    input: {
      name: string;
      role: CraftRole;
      scopes: string[];
      workspaceId?: string | null;
    },
    principal: CraftPrincipal
  ): Promise<{ record: ApiKeyRecord; plainToken: string }> {
    if (principal.role !== 'owner') {
      throw new ApiKeyAccessError('Only the workspace owner can mint new API keys.');
    }

    const name = typeof input.name === 'string' ? input.name.trim().slice(0, 80) : '';
    if (!name) {
      throw new ApiKeyValidationError('API key name is required.');
    }
    if (!isValidCraftRole(input.role)) {
      throw new ApiKeyValidationError('Invalid role specified for API key.');
    }
    const scopes = Array.isArray(input.scopes)
      ? input.scopes
          .filter((s): s is string => typeof s === 'string')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 30)
      : ['collections:read'];
    if (scopes.length === 0) {
      throw new ApiKeyValidationError('Select at least one permission scope.');
    }

    const randomPart = crypto.randomBytes(20).toString('hex');
    const plainToken = `craft_live_${randomPart}`;
    const keyPrefix = `${plainToken.slice(0, 17)}...`;
    const keyHash = hashApiKey(plainToken);
    const now = new Date().toISOString();
    const id = `key-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;

    const em = this.orm.em.fork();
    const created = await em.transactional(async (tx) => {
      const ent = tx.create(SystemApiKeyEntity, {
        id,
        name,
        keyPrefix,
        keyHash,
        role: input.role,
        scopes,
        workspaceId: input.workspaceId ?? null,
        lastUsedAt: null,
        revokedAt: null,
        createdAt: now,
      });
      tx.create(SystemAuditLogEntity, {
        id: `aud-key-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        timestamp: now,
        action: 'create',
        collectionName: '_api_keys',
        recordId: id,
        actor: principal.actor,
        workspaceId: input.workspaceId ?? null,
        summary: `Minted API key "${name}" (${keyPrefix}, role: ${input.role})`,
        metadataJson: { role: input.role, scopes },
      });
      await tx.flush();
      return ent;
    });

    return {
      record: sanitizeKeyRow(created),
      plainToken,
    };
  }

  async revokeKey(id: string, principal: CraftPrincipal): Promise<ApiKeyRecord> {
    if (principal.role !== 'owner') {
      throw new ApiKeyAccessError('Only the workspace owner can revoke API keys.');
    }
    const em = this.orm.em.fork();
    const now = new Date().toISOString();

    const updated = await em.transactional(async (tx) => {
      const existing = await tx.findOne(SystemApiKeyEntity, { id });
      if (!existing) {
        throw new ApiKeyValidationError(`API key "${id}" not found.`);
      }
      existing.revokedAt = now;
      tx.create(SystemAuditLogEntity, {
        id: `aud-keyrev-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        timestamp: now,
        action: 'update',
        collectionName: '_api_keys',
        recordId: id,
        actor: principal.actor,
        workspaceId: existing.workspaceId ?? null,
        summary: `Revoked API key "${existing.name}" (${existing.keyPrefix})`,
        metadataJson: null,
      });
      await tx.flush();
      return existing;
    });

    return sanitizeKeyRow(updated);
  }

  async verifyBearerToken(rawToken: string): Promise<CraftPrincipal | null> {
    if (!rawToken || !rawToken.startsWith('craft_live_')) return null;
    const candidateHash = hashApiKey(rawToken);
    const em = this.orm.em.fork();
    const row = await em.findOne(SystemApiKeyEntity, { keyHash: candidateHash });
    if (!row || row.revokedAt) return null;

    // Constant-time hash verification
    const expectedBuf = Buffer.from(String(row.keyHash), 'utf8');
    const actualBuf = Buffer.from(candidateHash, 'utf8');
    if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
      return null;
    }

    row.lastUsedAt = new Date().toISOString();
    await em.flush();

    return {
      role: row.role as CraftRole,
      actor: `API Key: ${row.name}`,
      source: 'api_key',
      apiKeyId: String(row.id),
      scopes: Array.isArray(row.scopes) ? row.scopes : [],
      workspaceId: row.workspaceId ?? null,
    };
  }
}
