import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyAgentApproval,
  compileInboxItem,
  createInboxEntry,
  detectCaptureType,
  filterActivityEvents,
  searchWorkspace,
  toggleProjectTask,
} from './workspaceLogic';
import {
  computeRadialLayout,
  extractGraphNodes,
  findShortestPath,
  getFocusedNeighborhood,
} from '@craft/graph';
import { SEED_WORKSPACES } from '@craft/fake-db';

function clonePrimaryWorkspace() {
  return structuredClone(SEED_WORKSPACES[0]);
}

test('detectCaptureType identifies repositories, websites, research links, files, and raw notes', () => {
  const repo = detectCaptureType('https://github.com/atelier/crdt-spatial-index');
  assert.equal(repo.type, 'repository');
  assert.equal(repo.suggestedTitle, 'atelier/crdt-spatial-index');

  const web = detectCaptureType('https://localfirstweb.dev/architecture');
  assert.equal(web.type, 'website');

  const pdf = detectCaptureType('Extracted notes', 'field-study-2026.pdf');
  assert.equal(pdf.type, 'pdf');
  assert.equal(pdf.suggestedTitle, 'field-study-2026');

  const note = detectCaptureType('Edge caching strategy for spatial memory indexes');
  assert.equal(note.type, 'note');
  assert.equal(note.suggestedTitle, 'Edge caching strategy for spatial memory indexes');
});

test('createInboxEntry detects duplicate title overlap and queues item cleanly', () => {
  const ws = clonePrimaryWorkspace();
  const initialCount = ws.inbox.length;
  const { workspace: next, item } = createInboxEntry(
    ws,
    'Local-First CRDT Sync Engine\nNotes comparing Automerge and Yjs storage overhead.'
  );

  assert.equal(next.inbox.length, initialCount + 1);
  assert.equal(item.status, 'needs_attention');
  assert.ok(item.duplicateWarning, 'Expected duplicate warning for matching title');
  assert.equal(next.activity[0].targetId, item.id);
});

test('compileInboxItem creates canonical knowledge, preserves original source, links graph edges, and logs activity', () => {
  const ws = clonePrimaryWorkspace();
  const inboxTarget = ws.inbox[0];
  const prevKnowledge = ws.knowledge.length;
  const prevSources = ws.sources.length;

  const { workspace: compiled, compiledKnowledgeId } = compileInboxItem(ws, inboxTarget.id, {
    title: 'Compiled Test Concept',
    category: 'research',
  });

  assert.ok(compiledKnowledgeId);
  assert.equal(compiled.knowledge.length, prevKnowledge + 1);
  assert.equal(compiled.sources.length, prevSources + 1);
  assert.equal(
    compiled.inbox.some((i) => i.id === inboxTarget.id),
    false
  );

  const createdPage = compiled.knowledge.find((k) => k.id === compiledKnowledgeId);
  assert.ok(createdPage);
  assert.equal(createdPage.title, 'Compiled Test Concept');
  assert.equal(createdPage.sourceIds.length, 1);
  assert.ok(
    compiled.edges.some(
      (e) => e.targetId === compiledKnowledgeId && e.relation === 'supports'
    )
  );
  assert.equal(compiled.activity[0].type, 'knowledge_created');
});

test('applyAgentApproval updates target knowledge and increments agent write ops on approval', () => {
  const ws = clonePrimaryWorkspace();
  const pending = ws.agentApprovals.find((a) => a.status === 'pending');
  assert.ok(pending, 'Seed workspace should contain a pending agent approval');

  const agentBefore = ws.agents.find((a) => a.id === pending.agentId)!;
  const approvedWs = applyAgentApproval(ws, pending.id, 'approved');

  const updatedApproval = approvedWs.agentApprovals.find((a) => a.id === pending.id)!;
  assert.equal(updatedApproval.status, 'approved');

  const agentAfter = approvedWs.agents.find((a) => a.id === pending.agentId)!;
  assert.equal(agentAfter.writeOpsTotal, agentBefore.writeOpsTotal + 1);
  assert.equal(approvedWs.activity[0].type, 'human_approval');
});

test('toggleProjectTask flips task state and records project activity', () => {
  const ws = clonePrimaryWorkspace();
  const proj = ws.projects[0];
  const task = proj.tasks.find((t) => t.status !== 'done')!;
  const updated = toggleProjectTask(ws, proj.id, task.id);

  const updatedTask = updated.projects[0].tasks.find((t) => t.id === task.id)!;
  assert.equal(updatedTask.status, 'done');
  assert.equal(updated.activity[0].type, 'project_updated');
});

test('graphEngine computes focused neighborhood by depth, shortest path, and radial layout', () => {
  const ws = clonePrimaryWorkspace();
  const allNodes = extractGraphNodes(ws);
  const focusId = ws.knowledge[0].id;

  const hop1 = getFocusedNeighborhood(allNodes, ws.edges, focusId, 1);
  const hop2 = getFocusedNeighborhood(allNodes, ws.edges, focusId, 2);

  assert.ok(hop1.nodes.length >= 2);
  assert.ok(hop2.nodes.length >= hop1.nodes.length);

  const layout = computeRadialLayout(hop1.nodes, hop1.distances, focusId, 900, 540);
  const center = layout.find((n) => n.id === focusId)!;
  assert.equal(center.x, 450);
  assert.equal(center.y, 270);

  const otherId = hop2.nodes[hop2.nodes.length - 1].id;
  const path = findShortestPath(ws.edges, focusId, otherId);
  assert.ok(path);
  assert.equal(path.nodeIds[0], focusId);
  assert.equal(path.nodeIds[path.nodeIds.length - 1], otherId);
});

test('searchWorkspace and filterActivityEvents return precise matches', () => {
  const ws = clonePrimaryWorkspace();
  const hits = searchWorkspace(ws, 'CRDT');
  assert.ok(hits.length >= 1);

  const agentEvents = filterActivityEvents(ws.activity, { actorType: 'agent' });
  assert.ok(agentEvents.every((e) => e.actorType === 'agent'));
});
