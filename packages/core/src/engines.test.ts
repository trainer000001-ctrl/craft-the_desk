import test from 'node:test';
import assert from 'node:assert/strict';
import { cloneSeedWorkspaces } from '@craft/fake-db';
import {
  analyzeKnowledgeHealth,
  buildSideBySideDiffRows,
  computeLineDiff,
  cosineSimilarity,
  exportWorkspaceToMarkdownVault,
  extractWikilinks,
  findActiveWikilinkQuery,
  findMissingWikilinkEdges,
  parseMarkdownVaultFiles,
  resolveLiveBacklinks,
  runHybridGraphRetrieval,
} from './index';

test('runHybridGraphRetrieval ranks exact lexical matches and boosts 1-hop graph neighbors', () => {
  const ws = cloneSeedWorkspaces()[0];
  const hits = runHybridGraphRetrieval(ws, 'CRDT sync engine provenance', 6);
  assert.ok(hits.length >= 2);
  assert.equal(hits[0].title, 'Local-First CRDT Sync Engine');
  assert.ok(hits.some((h) => h.graphBoost > 0), 'Expected at least one graph-boosted neighbor');

  // Test cosine similarity & RRF fusion boosting semantic match even with zero lexical overlap
  assert.equal(Number(cosineSimilarity([1, 0], [1, 0]).toFixed(2)), 1);
  assert.equal(Number(cosineSimilarity([1, 0], [0, 1]).toFixed(2)), 0);
  const targetId = ws.knowledge[ws.knowledge.length - 1].id;
  const rrfHits = runHybridGraphRetrieval(ws, 'completely unmatched xyz query', 5, new Map([[targetId, 0.94]]));
  assert.equal(rrfHits[0]?.id, targetId);
  assert.equal(rrfHits[0]?.vectorScore, 0.94);
});

test('computeLineDiff and buildSideBySideDiffRows detect additions, deletions, and unchanged lines accurately', () => {
  const before = '# Heading\nLine one\nOld line\nFooter';
  const after = '# Heading\nLine one\nUpdated line\nAdded insight\nFooter';
  const diff = computeLineDiff(before, after);

  assert.equal(diff.additions, 2);
  assert.equal(diff.deletions, 1);
  assert.equal(diff.unchanged, 3);
  assert.equal(diff.summary, '+2 / -1 lines');

  const sideBySide = buildSideBySideDiffRows(diff.lines);
  assert.ok(sideBySide.some((r) => r.leftType === 'remove' && r.rightType === 'add'));
  assert.ok(sideBySide.some((r) => r.leftType === 'empty' && r.rightType === 'add'));
});

test('wikilinks parser detects mentions, active caret autocomplete queries, live backlinks, and missing graph edges', () => {
  const ws = cloneSeedWorkspaces()[0];
  const pageA = ws.knowledge[0];
  const pageB = ws.knowledge[2];

  const markdown = `This architecture builds on [[${pageB.title}]] and [[Uncreated Concept|Draft Alias]].`;
  const mentions = extractWikilinks(markdown);
  assert.equal(mentions.length, 2);
  assert.equal(mentions[0].targetTitle, pageB.title);
  assert.equal(mentions[1].alias, 'Draft Alias');

  const openQuery = findActiveWikilinkQuery('See [[Provenance', 16);
  assert.ok(openQuery);
  assert.equal(openQuery.query, 'Provenance');
  assert.equal(findActiveWikilinkQuery('See [[Provenance]] done', 23), null);

  const updatedWs = {
    ...ws,
    knowledge: ws.knowledge.map((k) => (k.id === pageA.id ? { ...k, content: markdown } : k)),
  };
  const backlinks = resolveLiveBacklinks(updatedWs, pageB.id);
  assert.ok(backlinks.some((b) => b.kind === 'wikilink' && b.sourcePageId === pageA.id));

  const missingEdges = findMissingWikilinkEdges(
    { ...updatedWs, edges: [] },
    pageA.id,
    markdown
  );
  assert.equal(missingEdges.length, 1);
  assert.equal(missingEdges[0].targetId, pageB.id);
  assert.equal(missingEdges[0].relation, 'references');
});

test('analyzeKnowledgeHealth detects orphans, unresolved wikilinks, and numeric metric divergences', () => {
  const ws = cloneSeedWorkspaces()[0];
  const mutated = {
    ...ws,
    knowledge: [
      ...ws.knowledge,
      {
        ...ws.knowledge[0],
        id: 'kn-orphan-test',
        slug: 'orphan-test',
        title: 'Isolated Benchmark Note',
        verifiedStatus: 'draft' as const,
        summary: 'Local-First CRDT Sync Engine throughput measured at 850ms latency.',
        content: 'Links to [[Nonexistent Architecture Page]] and cites 850ms latency.',
        claims: [{ id: 'c1', statement: 'Latency is 850ms under load.', status: 'claim' as const, updatedAt: new Date().toISOString() }],
        sourceIds: [],
      },
    ],
  };
  const report = analyzeKnowledgeHealth(mutated);
  assert.ok(report.score >= 15 && report.score <= 100);
  assert.ok(report.orphanCount >= 1);
  assert.ok(report.unresolvedLinkCount >= 1);
  assert.ok(report.issues.some((i) => i.kind === 'unresolved_wikilink' && i.missingWikilinkTitle === 'Nonexistent Architecture Page'));
  assert.ok(report.issues.some((i) => i.kind === 'orphan_page' && i.pageId === 'kn-orphan-test'));
});

test('exportWorkspaceToMarkdownVault and parseMarkdownVaultFiles roundtrip YAML frontmatter and wikilinks', () => {
  const ws = cloneSeedWorkspaces()[0];
  const bundle = exportWorkspaceToMarkdownVault(ws);
  assert.equal(bundle.format, 'craft-obsidian-vault-v1');
  assert.equal(bundle.fileCount, ws.knowledge.length);
  assert.ok(bundle.files[0].markdown.startsWith('---\n'));

  const parsed = parseMarkdownVaultFiles(bundle.files.map((f) => ({ path: f.path, markdown: f.markdown })));
  assert.equal(parsed.length, ws.knowledge.length);
  assert.equal(parsed[0].title, ws.knowledge[0].title);
  assert.equal(parsed[0].category, ws.knowledge[0].category);
});
