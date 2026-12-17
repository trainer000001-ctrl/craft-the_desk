import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultPrincipal } from '@craft/manifest';
import {
  CollectionAccessError,
  createCraftDb,
} from './index';

test('@craft/db compiles all 17 built-in manifest collections and seeds system + domain records', async () => {
  const db = await createCraftDb({ dbName: ':memory:' });
  try {
    const collections = await db.collections.listCollections('ws-foundry');
    assert.equal(collections.length, 17);
    assert.equal(collections.filter((c) => c.kind === 'system').length, 7);
    assert.equal(collections.filter((c) => c.kind === 'domain').length, 10);

    const colRecords = await db.collections.listRecords('_collections');
    assert.equal(colRecords.totalItems, 17);

    const migRecords = await db.collections.listRecords('_migrations');
    assert.equal(migRecords.totalItems, 1);

    const hooks = await db.hooks.listHooks();
    assert.equal(hooks.length, 2);

    const workspaces = await db.repository.findAll();
    assert.equal(workspaces.length, 2);
  } finally {
    await db.close();
  }
});

test('@craft/db enforces policy rules, supports custom runtime collections, relation expand, and snapshot import/export', async () => {
  const db = await createCraftDb({ dbName: ':memory:' });
  const owner = createDefaultPrincipal('owner', 'Elena');
  const viewer = createDefaultPrincipal('viewer', 'ReadOnlyGuest');

  try {
    // 1. Read-only system collection rejects public writes
    await assert.rejects(
      () =>
        db.collections.createRecord(
          '_audit_logs',
          {
            timestamp: new Date().toISOString(),
            action: 'create',
            collectionName: 'knowledge',
            recordId: 'x',
            actor: 'Mallory',
            summary: 'Tamper attempt',
          },
          { principal: owner }
        ),
      CollectionAccessError
    );

    // 2. Viewer role is blocked from mutating domain collections
    await assert.rejects(
      () =>
        db.collections.createRecord(
          'knowledge',
          {
            title: 'Blocked Write',
            slug: 'blocked-write',
            category: 'concept',
            summary: 'Should fail',
            content: 'Body',
          },
          { workspaceId: 'ws-foundry', principal: viewer }
        ),
      CollectionAccessError
    );

    // 3. Runtime Custom Collection creation + CRUD + Snapshot export/import
    const customManifest = await db.collections.createCustomCollection(
      {
        name: 'lab_benchmarks',
        label: 'Lab Benchmarks',
        description: 'Custom runtime evaluation records.',
        workspaceScoped: true,
        fields: [
          { name: 'suite', label: 'Suite', type: 'string', required: true },
          { name: 'score', label: 'Score', type: 'number', required: true },
          { name: 'relatedPage', label: 'Page', type: 'relation', relationCollection: 'knowledge' },
        ],
      },
      owner
    );
    assert.equal(customManifest.name, 'lab_benchmarks');

    const workspaces = await db.repository.findAll();
    const firstKnowledgeId = workspaces[0].knowledge[0].id;

    const createdCustom = await db.collections.createRecord(
      'lab_benchmarks',
      {
        suite: 'BM25 + Graph Recall',
        score: 94.5,
        relatedPage: firstKnowledgeId,
      },
      { workspaceId: 'ws-foundry', principal: owner }
    );
    assert.equal(createdCustom.suite, 'BM25 + Graph Recall');

    // Relation expansion resolves linked knowledge page title
    const expandedList = await db.collections.listRecords('lab_benchmarks', {
      workspaceId: 'ws-foundry',
      expand: ['relatedPage'],
      principal: owner,
    });
    assert.equal(expandedList.totalItems, 1);
    assert.equal(expandedList.items[0]._expanded.relatedPage.id, firstKnowledgeId);

    // Export & re-import snapshot
    const snapshot = await db.collections.exportCollectionSnapshot('lab_benchmarks', {
      workspaceId: 'ws-foundry',
      principal: owner,
    });
    assert.equal(snapshot.count, 1);
    const importRes = await db.collections.importCollectionSnapshot(
      'lab_benchmarks',
      [{ suite: 'Imported Suite', score: 88.2 }],
      { workspaceId: 'ws-foundry', principal: owner }
    );
    assert.equal(importRes.imported, 1);

    // 4. API key mint -> verify -> scoped enforcement -> revoke
    const { record: mintedKey, plainToken } = await db.apiKeys.mintKey(
      {
        name: 'Research Bot Key',
        role: 'agent',
        scopes: ['knowledge:read'],
        workspaceId: 'ws-foundry',
      },
      owner
    );
    assert.ok(plainToken.startsWith('craft_live_'));

    const verifiedPrincipal = await db.apiKeys.verifyBearerToken(plainToken);
    assert.ok(verifiedPrincipal);
    assert.equal(verifiedPrincipal.role, 'agent');
    assert.equal(verifiedPrincipal.source, 'api_key');

    // API key can read knowledge, cannot write knowledge
    const readRes = await db.collections.listRecords('knowledge', {
      workspaceId: 'ws-foundry',
      principal: verifiedPrincipal,
    });
    assert.ok(readRes.totalItems > 0);
    await assert.rejects(
      () =>
        db.collections.createRecord(
          'knowledge',
          {
            title: 'Out of scope',
            slug: 'out-of-scope',
            category: 'concept',
            summary: 'x',
            content: 'y',
          },
          { workspaceId: 'ws-foundry', principal: verifiedPrincipal }
        ),
      CollectionAccessError
    );

    // Revoking key immediately invalidates bearer token
    await db.apiKeys.revokeKey(mintedKey.id, owner);
    const afterRevoke = await db.apiKeys.verifyBearerToken(plainToken);
    assert.equal(afterRevoke, null);
  } finally {
    await db.close();
  }
});

test('@craft/db AuthRepository, HookRepository, and EmbeddingRepository enforce scrypt auth, sessions, hooks, and vectors', async () => {
  const db = await createCraftDb({ dbName: ':memory:' });
  try {
    // First registered user claims Owner role
    const first = await db.auth.registerUser({
      email: 'owner@craft.local',
      displayName: 'Elena Vance',
      password: 'strong-password-123',
    });
    assert.equal(first.user.role, 'owner');
    assert.ok(first.sessionToken.startsWith('craft_sess_'));
    assert.equal('passwordHash' in (first.user as any), false);

    // Second registered user defaults to Editor
    const second = await db.auth.registerUser({
      email: 'editor@craft.local',
      displayName: 'Marcus Reid',
      password: 'another-password-456',
    });
    assert.equal(second.user.role, 'editor');

    // Verify session & login
    const verified = await db.auth.verifySessionToken(first.sessionToken);
    assert.ok(verified);
    assert.equal(verified.principal.role, 'owner');
    assert.equal(verified.principal.source, 'session');

    const badLogin = await db.auth.loginUser({ email: 'owner@craft.local', password: 'wrong-password' });
    assert.equal(badLogin, null);

    const goodLogin = await db.auth.loginUser({ email: 'owner@craft.local', password: 'strong-password-123' });
    assert.ok(goodLogin);
    assert.equal(goodLogin.user.id, first.user.id);

    // Owner updates second member role
    const demoted = await db.auth.updateUserRole(second.user.id, 'viewer', verified.principal);
    assert.equal(demoted.role, 'viewer');

    // Logout revokes session
    await db.auth.logoutSession(first.sessionToken);
    assert.equal(await db.auth.verifySessionToken(first.sessionToken), null);

    // Hooks CRUD & matching
    const hook = await db.hooks.createHook(
      {
        name: 'Custom Knowledge Hook',
        collectionName: 'knowledge',
        triggerEvent: 'record.updated',
        actionType: 'flag_health_audit',
        targetPrompt: 'Audit updated page',
      },
      verified.principal
    );
    const matches = await db.hooks.findMatchingHooks('knowledge', 'record.updated', 'ws-foundry');
    assert.ok(matches.some((h) => h.id === hook.id));

    // Embeddings upsert & query
    await db.embeddings.upsertEmbeddings('ws-foundry', [
      { itemId: 'kn-1', kind: 'knowledge', model: 'gemini-embedding-2', contentHash: 'abc', vector: [0.1, 0.9, 0.2] },
    ]);
    const stored = await db.embeddings.getWorkspaceEmbeddings('ws-foundry');
    assert.equal(stored.get('kn-1')?.vector.length, 3);
  } finally {
    await db.close();
  }
});
