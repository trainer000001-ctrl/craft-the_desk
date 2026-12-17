import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_COLLECTION_MANIFESTS,
  COLLECTION_MANIFEST_MAP,
  DOMAIN_COLLECTION_MANIFESTS,
  KNOWLEDGE_MANIFEST,
  SCREEN_MANIFESTS,
  SYSTEM_API_KEYS_MANIFEST,
  SYSTEM_COLLECTION_MANIFESTS,
  SYSTEM_HOOKS_MANIFEST,
  SYSTEM_USERS_MANIFEST,
  buildValidatedCustomManifest,
  createDefaultPrincipal,
  evaluateCollectionPolicy,
  generateOpenApiSpec,
  getCollectionManifest,
  getMcpToolDefinitions,
  validateCollectionRecord,
} from './index';

test('@craft/manifest registers all 7 system collections and 10 domain collections with unique names and tables', () => {
  assert.equal(SYSTEM_COLLECTION_MANIFESTS.length, 7);
  assert.equal(DOMAIN_COLLECTION_MANIFESTS.length, 10);
  assert.equal(ALL_COLLECTION_MANIFESTS.length, 17);

  const names = new Set(ALL_COLLECTION_MANIFESTS.map((c) => c.name));
  const tables = new Set(ALL_COLLECTION_MANIFESTS.map((c) => c.tableName));
  assert.equal(names.size, ALL_COLLECTION_MANIFESTS.length);
  assert.equal(tables.size, ALL_COLLECTION_MANIFESTS.length);

  // Every read-only system ledger blocks direct create/delete
  const audit = getCollectionManifest('_audit_logs');
  assert.ok(audit);
  assert.equal(audit.rules.create, 'system_only');
  assert.equal(audit.rules.delete, 'system_only');
  assert.equal(SYSTEM_API_KEYS_MANIFEST.rules.list, 'owner_only');
  assert.equal(SYSTEM_USERS_MANIFEST.rules.list, 'owner_only');
  assert.equal(SYSTEM_HOOKS_MANIFEST.rules.create, 'owner_only');

  // OpenAPI 3.1 and MCP tool compilation
  const spec = generateOpenApiSpec(ALL_COLLECTION_MANIFESTS) as { openapi: string; paths: Record<string, unknown>; components: { schemas: Record<string, unknown> } };
  assert.equal(spec.openapi, '3.1.0');
  assert.ok(spec.paths['/collections/knowledge/records']);
  assert.ok(spec.paths['/mcp/call']);
  assert.ok(spec.components.schemas.KnowledgeEntity);

  const tools = getMcpToolDefinitions(ALL_COLLECTION_MANIFESTS);
  assert.equal(tools.length, 5);
  assert.ok(tools.some((t) => t.name === 'propose_diff'));
});

test('@craft/manifest validator enforces required fields, enum allowlists, and strips unknown keys', () => {
  const invalid = validateCollectionRecord(
    KNOWLEDGE_MANIFEST,
    { title: '', category: 'not_a_real_category', summary: 'ok', content: 'body' },
    'create'
  );
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.title);
  assert.ok(invalid.errors.category);

  const valid = validateCollectionRecord(
    KNOWLEDGE_MANIFEST,
    {
      title: 'Manifest Contract',
      slug: 'manifest-contract',
      category: 'technology',
      summary: 'Single source of truth.',
      content: '## Contract\nDriven by manifest.',
      rogueField: 'should-be-stripped',
    },
    'create'
  );
  assert.equal(valid.valid, true);
  assert.equal(valid.data.title, 'Manifest Contract');
  assert.equal(valid.data.verifiedStatus, 'draft');
  assert.equal('rogueField' in valid.data, false);
});

test('@craft/manifest policy engine enforces roles, read-only viewers, owner_only, and scoped API keys', () => {
  const owner = createDefaultPrincipal('owner', 'Elena');
  const viewer = createDefaultPrincipal('viewer', 'Guest');
  const agent = createDefaultPrincipal('agent', 'Researcher');

  // Viewer can read knowledge, cannot create/delete
  assert.equal(evaluateCollectionPolicy(KNOWLEDGE_MANIFEST, 'list', viewer).allowed, true);
  assert.equal(evaluateCollectionPolicy(KNOWLEDGE_MANIFEST, 'create', viewer).allowed, false);

  // Owner can list _api_keys, viewer/agent cannot
  assert.equal(evaluateCollectionPolicy(SYSTEM_API_KEYS_MANIFEST, 'list', owner).allowed, true);
  assert.equal(evaluateCollectionPolicy(SYSTEM_API_KEYS_MANIFEST, 'list', viewer).allowed, false);
  assert.equal(evaluateCollectionPolicy(SYSTEM_API_KEYS_MANIFEST, 'list', agent).allowed, false);

  // Agent cannot delete canonical knowledge directly
  assert.equal(evaluateCollectionPolicy(KNOWLEDGE_MANIFEST, 'delete', agent).allowed, false);

  // Scoped API key permits only explicitly granted collections/operations
  const scopedKeyPrincipal = {
    role: 'agent' as const,
    actor: 'Key:ResearchBot',
    source: 'api_key' as const,
    apiKeyId: 'key-1',
    scopes: ['knowledge:read', 'agent_approvals:create'],
  };
  assert.equal(evaluateCollectionPolicy(KNOWLEDGE_MANIFEST, 'list', scopedKeyPrincipal).allowed, true);
  assert.equal(evaluateCollectionPolicy(KNOWLEDGE_MANIFEST, 'create', scopedKeyPrincipal).allowed, false);
});

test('@craft/manifest buildValidatedCustomManifest rejects invalid slugs and builds valid runtime schemas', () => {
  const builtIns = new Set(COLLECTION_MANIFEST_MAP.keys());
  const bad = buildValidatedCustomManifest({ name: '_system_bad', label: 'Bad', fields: [] }, builtIns);
  assert.equal(bad.ok, false);

  const ok = buildValidatedCustomManifest(
    {
      name: 'research_benchmarks',
      label: 'Research Benchmarks',
      description: 'Latency and recall metrics across retrieval runs.',
      fields: [
        { name: 'suite', label: 'Suite Name', type: 'string', required: true },
        { name: 'recallScore', label: 'Recall @10', type: 'number', required: true },
        { name: 'tier', label: 'Tier', type: 'enum', options: ['baseline', 'hybrid', 'graph'] },
      ],
    },
    builtIns
  );
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.manifest.kind, 'custom');
    assert.equal(ok.manifest.isCustom, true);
    assert.equal(ok.manifest.tableName, '_custom_records');
    assert.equal(ok.manifest.fields.length, 4); // 3 custom + updatedAt
  }
});

test('@craft/manifest screen registry references only valid registered collections', () => {
  assert.ok(SCREEN_MANIFESTS.some((s) => s.id === 'collections'));
  for (const screen of SCREEN_MANIFESTS) {
    if (screen.collectionName) {
      assert.ok(
        getCollectionManifest(screen.collectionName),
        `Screen ${screen.id} references unknown collection ${screen.collectionName}`
      );
    }
  }
});
