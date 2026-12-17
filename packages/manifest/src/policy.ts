import type { CraftPrincipal, CraftRole } from '@craft/types';
import type { CollectionManifest, CollectionOperation, CollectionPolicyRule } from './schema';

export const CRAFT_ROLES: readonly CraftRole[] = ['owner', 'editor', 'agent', 'viewer'] as const;

export const COLLECTION_POLICY_RULES: readonly CollectionPolicyRule[] = [
  'public',
  'viewer_read',
  'workspace',
  'editor_write',
  'agent_propose',
  'owner_only',
  'system_only',
] as const;

export interface PolicyDecision {
  allowed: boolean;
  rule: CollectionPolicyRule;
  reason?: string;
}

export function isValidCraftRole(value: unknown): value is CraftRole {
  return typeof value === 'string' && (CRAFT_ROLES as readonly string[]).includes(value);
}

export function isValidPolicyRule(value: unknown): value is CollectionPolicyRule {
  return (
    typeof value === 'string' &&
    (COLLECTION_POLICY_RULES as readonly string[]).includes(value)
  );
}

export function createDefaultPrincipal(role: CraftRole = 'owner', actor = 'You'): CraftPrincipal {
  return {
    role,
    actor,
    source: 'role_context',
  };
}

function scopeAllows(
  scopes: readonly string[] | undefined,
  collectionName: string,
  operation: CollectionOperation
): boolean {
  if (!scopes || scopes.length === 0) return false;
  const isRead = operation === 'list' || operation === 'view';
  for (const rawScope of scopes) {
    const scope = rawScope.trim();
    if (scope === '*' || scope === 'collections:*') return true;
    if (isRead && (scope === 'collections:read' || scope === `${collectionName}:read`)) return true;
    if (!isRead && (scope === 'collections:write' || scope === `${collectionName}:write`)) return true;
    if (scope === `${collectionName}:*` || scope === `${collectionName}:${operation}`) return true;
  }
  return false;
}

export function evaluateCollectionPolicy(
  manifest: Pick<CollectionManifest, 'name' | 'rules'>,
  operation: CollectionOperation,
  principal: CraftPrincipal = createDefaultPrincipal('owner')
): PolicyDecision {
  const rule = manifest.rules[operation];
  const isRead = operation === 'list' || operation === 'view';

  if (rule === 'system_only') {
    return {
      allowed: false,
      rule,
      reason: `Collection "${manifest.name}" forbids "${operation}" via public API (system_only).`,
    };
  }

  // Enforce scoped API key restrictions when authenticated via _api_keys
  if (principal.source === 'api_key') {
    if (!scopeAllows(principal.scopes, manifest.name, operation)) {
      return {
        allowed: false,
        rule,
        reason: `API key lacks required scope for ${manifest.name}:${operation}.`,
      };
    }
  }

  switch (rule) {
    case 'public':
      return { allowed: true, rule };

    case 'viewer_read':
      if (isRead) return { allowed: true, rule };
      if (principal.role === 'owner' || principal.role === 'editor') {
        return { allowed: true, rule };
      }
      return {
        allowed: false,
        rule,
        reason: `Role "${principal.role}" does not have write access under policy "viewer_read".`,
      };

    case 'workspace':
      if (isRead) return { allowed: true, rule };
      if (principal.role === 'viewer') {
        return {
          allowed: false,
          rule,
          reason: `Role "viewer" is read-only and cannot perform "${operation}" on "${manifest.name}".`,
        };
      }
      if (
        principal.role === 'agent' &&
        manifest.name === 'knowledge' &&
        operation === 'delete'
      ) {
        return {
          allowed: false,
          rule,
          reason: 'Role "agent" cannot delete canonical knowledge pages without human approval.',
        };
      }
      return { allowed: true, rule };

    case 'editor_write':
      if (isRead) return { allowed: true, rule };
      if (principal.role === 'owner' || principal.role === 'editor') {
        return { allowed: true, rule };
      }
      return {
        allowed: false,
        rule,
        reason: `Role "${principal.role}" cannot perform "${operation}" on "${manifest.name}" (requires editor or owner).`,
      };

    case 'agent_propose':
      if (isRead) return { allowed: true, rule };
      if (principal.role === 'owner' || principal.role === 'editor' || principal.role === 'agent') {
        return { allowed: true, rule };
      }
      return {
        allowed: false,
        rule,
        reason: `Role "viewer" cannot perform "${operation}" on "${manifest.name}".`,
      };

    case 'owner_only':
      if (principal.role === 'owner') return { allowed: true, rule };
      return {
        allowed: false,
        rule,
        reason: `Operation "${operation}" on "${manifest.name}" requires "owner" role (current: "${principal.role}").`,
      };
  }
}
