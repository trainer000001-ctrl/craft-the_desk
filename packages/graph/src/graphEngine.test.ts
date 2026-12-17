import test from 'node:test';
import assert from 'node:assert/strict';
import { SEED_WORKSPACES } from '@craft/fake-db';
import {
  computeRadialLayout,
  extractGraphNodes,
  findShortestPath,
  getFocusedNeighborhood,
} from './graphEngine';

test('@craft/graph extracts nodes, computes neighborhoods, finds shortest paths, and lays out positions', () => {
  const ws = structuredClone(SEED_WORKSPACES[0]);
  const nodes = extractGraphNodes(ws);
  assert.ok(nodes.length >= ws.knowledge.length + ws.projects.length);

  const neighborhood = getFocusedNeighborhood(nodes, ws.edges, 'knw-crdt-sync', 1);
  assert.ok(neighborhood.nodes.some((n) => n.id === 'knw-crdt-sync'));
  assert.ok(neighborhood.edges.length >= 2);

  const targetProjectId = ws.projects[0].id;
  const path = findShortestPath(ws.edges, 'knw-crdt-sync', targetProjectId);
  assert.ok(path);
  assert.ok(path.nodeIds.length >= 2);
  assert.equal(path.nodeIds[0], 'knw-crdt-sync');
  assert.equal(path.nodeIds[path.nodeIds.length - 1], targetProjectId);

  const positioned = computeRadialLayout(
    neighborhood.nodes,
    neighborhood.distances,
    'knw-crdt-sync',
    640,
    380
  );
  const center = positioned.find((n) => n.id === 'knw-crdt-sync');
  assert.ok(center);
  assert.equal(center.x, 320);
  assert.equal(center.y, 190);
});
