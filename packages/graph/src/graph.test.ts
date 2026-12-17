import test from 'node:test';
import assert from 'node:assert/strict';
import { cloneSeedWorkspaces } from '@craft/fake-db';
import {
  computeClusterLayout,
  computeForceLayout,
  extractGraphNodes,
  filterGraphByTimestamp,
  findGraphGaps,
  getFocusedNeighborhood,
} from './index';

test('@craft/graph computes deterministic force layout, cluster layout, graph gaps, and time-travel snapshots', () => {
  const ws = cloneSeedWorkspaces()[0];
  const allNodes = extractGraphNodes(ws);
  const focusId = ws.knowledge[0].id;
  const neighborhood = getFocusedNeighborhood(allNodes, ws.edges, focusId, 2);

  const forceA = computeForceLayout(neighborhood.nodes, neighborhood.edges, neighborhood.distances, focusId, 900, 520);
  const forceB = computeForceLayout(neighborhood.nodes, neighborhood.edges, neighborhood.distances, focusId, 900, 520);
  assert.deepEqual(forceA, forceB, 'Force layout must be 100% deterministic');
  assert.equal(forceA.find((n) => n.id === focusId)?.x, 450);

  const clustered = computeClusterLayout(neighborhood.nodes, 900, 520);
  assert.equal(clustered.length, neighborhood.nodes.length);
  assert.ok(clustered.every((n) => typeof n.clusterLabel === 'string'));

  // Add an isolated orphan node and verify gap finder detects it
  const withOrphan = [
    ...allNodes,
    { id: 'kn-lonely', label: 'Lonely Concept', subtitle: 'concept', kind: 'knowledge' as const, degree: 0, createdAt: '2026-12-20T00:00:00.000Z' },
  ];
  const gaps = findGraphGaps(withOrphan, ws.edges);
  assert.ok(gaps.orphanNodes.some((n) => n.id === 'kn-lonely'));
  assert.ok(gaps.suggestedBridges.some((b) => b.sourceId === 'kn-lonely'));

  const filtered = filterGraphByTimestamp(withOrphan, ws.edges, '2026-12-19T00:00:00.000Z');
  assert.equal(filtered.nodes.some((n) => n.id === 'kn-lonely'), false);
});
