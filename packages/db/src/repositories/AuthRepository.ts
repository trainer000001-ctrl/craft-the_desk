import crypto from 'node:crypto';
import type { MikroORM } from '@mikro-orm/sqlite';
import type { AuthUserRecord, CraftPrincipal, CraftRole } from '@craft/types';
import { SystemSessionEntity, SystemUserEntity } from '../entities';
import { CollectionAccessError, CollectionValidationError, appendAuditLog } from './CollectionRepository';

const VALID_ROLES = new Set<CraftRole>(['owner', 'editor', 'agent', 'viewer']);
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

function hashSessionToken(plainToken: string): string {
  return crypto.createHash('sha256').update(plainToken).digest('hex');
}

function hashPassword(password: string, saltHex?: string): { hashHex: string; saltHex: string } {
  const salt = saltHex ?? crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hashHex: derived, saltHex: salt };
}

function verifyPassword(password: string, storedHashHex: string, storedSaltHex: string): boolean {
  const derived = crypto.scryptSync(password, storedSaltHex, 64);
  const stored = Buffer.from(storedHashHex, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function toSafeUser(row: Record<string, any>): AuthUserRecord {
  return {
    id: String(row.id),
    email: String(row.email),
    displayName: String(row.displayName),
    role: row.role as CraftRole,
    createdAt: String(row.createdAt),
    lastLoginAt: row.lastLoginAt ? String(row.lastLoginAt) : null,
  };
}

export class AuthRepository {
  constructor(private readonly orm: MikroORM) {}

  async countUsers(): Promise<number> {
    const em = this.orm.em.fork();
    return em.count(SystemUserEntity, {});
  }

  async listUsers(principal: CraftPrincipal): Promise<AuthUserRecord[]> {
    if (principal.role !== 'owner') {
      throw new CollectionAccessError('Only the workspace owner can inspect workspace members.');
    }
    const em = this.orm.em.fork();
    const rows = await em.find(SystemUserEntity, {}, { orderBy: { createdAt: 'ASC' } });
    return rows.map(toSafeUser);
  }

  async registerUser(input: {
    email: string;
    displayName: string;
    password: string;
  }): Promise<{ user: AuthUserRecord; sessionToken: string }> {
    const email = String(input.email ?? '').trim().toLowerCase();
    const displayName = String(input.displayName ?? '').trim();
    const password = String(input.password ?? '');

    if (!email || !email.includes('@') || email.length > 160) {
      throw new CollectionValidationError('A valid email address is required.', { email: 'Invalid email address.' });
    }
    if (displayName.length < 2 || displayName.length > 80) {
      throw new CollectionValidationError('Display name must be between 2 and 80 characters.', {
        displayName: 'Invalid display name.',
      });
    }
    if (password.length < 8 || password.length > 128) {
      throw new CollectionValidationError('Password must be at least 8 characters.', {
        password: 'Password must be 8–128 characters.',
      });
    }

    const em = this.orm.em.fork();
    const existing = await em.findOne(SystemUserEntity, { email });
    if (existing) {
      throw new CollectionValidationError('An account with this email already exists.', {
        email: 'Email already registered.',
      });
    }

    const totalUsers = await em.count(SystemUserEntity, {});
    // First registered user claims the Owner seat; subsequent users default to Editor
    const role: CraftRole = totalUsers === 0 ? 'owner' : 'editor';

    const { hashHex, saltHex } = hashPassword(password);
    const now = new Date().toISOString();
    const userId = `usr-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const sessionToken = `craft_sess_${crypto.randomBytes(24).toString('base64url')}`;
    const tokenHash = hashSessionToken(sessionToken);
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();

    const userRow = await em.transactional(async (tx) => {
      const created = tx.create(SystemUserEntity, {
        id: userId,
        email,
        displayName,
        role,
        passwordHash: hashHex,
        passwordSalt: saltHex,
        createdAt: now,
        lastLoginAt: now,
      });

      tx.create(SystemSessionEntity, {
        id: `sess-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        userId,
        tokenHash,
        expiresAt,
        createdAt: now,
      });

      await appendAuditLog(tx, {
        action: 'create',
        collectionName: '_users',
        recordId: userId,
        actor: displayName,
        workspaceId: null,
        summary: `Registered ${role} account "${displayName}" (${email})`,
        metadataJson: { role, firstOwnerClaim: totalUsers === 0 },
      });

      await tx.flush();
      return created;
    });

    return { user: toSafeUser(userRow), sessionToken };
  }

  async loginUser(input: {
    email: string;
    password: string;
  }): Promise<{ user: AuthUserRecord; sessionToken: string } | null> {
    const email = String(input.email ?? '').trim().toLowerCase();
    const password = String(input.password ?? '');
    if (!email || !password) return null;

    const em = this.orm.em.fork();
    const user = await em.findOne(SystemUserEntity, { email });
    if (!user || !user.passwordHash || !user.passwordSalt) return null;

    if (!verifyPassword(password, String(user.passwordHash), String(user.passwordSalt))) {
      return null;
    }

    const now = new Date().toISOString();
    const sessionToken = `craft_sess_${crypto.randomBytes(24).toString('base64url')}`;
    const tokenHash = hashSessionToken(sessionToken);
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();

    await em.transactional(async (tx) => {
      const target = await tx.findOne(SystemUserEntity, { id: user.id });
      if (target) {
        target.lastLoginAt = now;
      }
      tx.create(SystemSessionEntity, {
        id: `sess-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        userId: user.id,
        tokenHash,
        expiresAt,
        createdAt: now,
      });
      await tx.flush();
    });

    return {
      user: toSafeUser({ ...user, lastLoginAt: now }),
      sessionToken,
    };
  }

  async verifySessionToken(plainToken: string): Promise<{ principal: CraftPrincipal; user: AuthUserRecord } | null> {
    const trimmed = plainToken.trim();
    if (!trimmed.startsWith('craft_sess_')) return null;

    const em = this.orm.em.fork();
    const tokenHash = hashSessionToken(trimmed);
    const session = await em.findOne(SystemSessionEntity, { tokenHash });
    if (!session) return null;

    if (Date.parse(String(session.expiresAt)) < Date.now()) {
      em.remove(session);
      await em.flush();
      return null;
    }

    const user = await em.findOne(SystemUserEntity, { id: session.userId });
    if (!user) return null;

    const safe = toSafeUser(user);
    return {
      user: safe,
      principal: {
        role: safe.role,
        actor: safe.displayName,
        source: 'session',
        userId: safe.id,
        email: safe.email,
      },
    };
  }

  async logoutSession(plainToken: string): Promise<void> {
    const trimmed = plainToken.trim();
    if (!trimmed.startsWith('craft_sess_')) return;
    const em = this.orm.em.fork();
    const tokenHash = hashSessionToken(trimmed);
    const session = await em.findOne(SystemSessionEntity, { tokenHash });
    if (session) {
      em.remove(session);
      await em.flush();
    }
  }

  async updateUserRole(
    userId: string,
    role: CraftRole,
    principal: CraftPrincipal
  ): Promise<AuthUserRecord> {
    if (principal.role !== 'owner') {
      throw new CollectionAccessError('Only the workspace owner can change member roles.');
    }
    if (!VALID_ROLES.has(role)) {
      throw new CollectionValidationError('Unsupported role.', { role: 'Invalid role.' });
    }
    const em = this.orm.em.fork();
    const updated = await em.transactional(async (tx) => {
      const user = await tx.findOne(SystemUserEntity, { id: userId });
      if (!user) {
        throw new CollectionValidationError('User not found.', { id: 'User not found.' });
      }
      user.role = role;
      await appendAuditLog(tx, {
        action: 'update',
        collectionName: '_users',
        recordId: userId,
        actor: principal.actor,
        workspaceId: null,
        summary: `Updated member "${user.displayName}" role to ${role}`,
        metadataJson: { role },
      });
      await tx.flush();
      return user;
    });

    return toSafeUser(updated);
  }
}
