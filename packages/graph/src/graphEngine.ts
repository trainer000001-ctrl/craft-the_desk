import type {
  EdgeRelationType,
  GraphEdge,
  GraphNodeKind,
  WorkspaceData,
} from '@craft/types';

export interface GraphNodeView {
  id: string;
  label: string;
  subtitle: string;
  kind: GraphNodeKind;
  category?: string;
  degree: number;
  createdAt?: string;
}

export interface PositionedGraphNode extends GraphNodeView {
  x: number;
  y: number;
  ring: number;
  clusterLabel?: string;
}

export function extractGraphNodes(workspace: WorkspaceData): GraphNodeView[] {
  const degreeMap = new Map<string, number>();
  for (const edge of workspace.edges) {
    degreeMap.set(edge.sourceId, (degreeMap.get(edge.sourceId) ?? 0) + 1);
    degreeMap.set(edge.targetId, (degreeMap.get(edge.targetId) ?? 0) + 1);
  }

  const nodes: GraphNodeView[] = [];

  for (const k of workspace.knowledge) {
    const kind: GraphNodeKind =
      k.category === 'person'
        ? 'person'
        : k.category === 'decision'
          ? 'decision'
          : 'knowledge';
    nodes.push({
      id: k.id,
      label: k.title,
      subtitle: k.category,
      kind,
      category: k.category,
      degree: degreeMap.get(k.id) ?? 0,
      createdAt: k.createdAt,
    });
  }

  for (const p of workspace.projects) {
    nodes.push({
      id: p.id,
      label: p.name,
      subtitle: `${p.code} · project`,
      kind: 'project',
      degree: degreeMap.get(p.id) ?? 0,
      createdAt: p.lastActivityAt,
    });
  }

  for (const s of workspace.sources) {
    nodes.push({
      id: s.id,
      label: s.title,
      subtitle: `${s.type} source`,
      kind: 'source',
      degree: degreeMap.get(s.id) ?? 0,
      createdAt: s.receivedAt,
    });
  }

  return nodes;
}

export interface NeighborhoodResult {
  nodes: GraphNodeView[];
  edges: GraphEdge[];
  distances: Map<string, number>;
}

export function getFocusedNeighborhood(
  allNodes: GraphNodeView[],
  allEdges: GraphEdge[],
  focusId: string,
  maxDepth: number,
  allowedKinds?: Set<GraphNodeKind>,
  allowedRelations?: Set<EdgeRelationType>
): NeighborhoodResult {
  const nodeMap = new Map(allNodes.map((n) => [n.id, n]));
  const focusNode = nodeMap.get(focusId);
  if (!focusNode) {
    return { nodes: [], edges: [], distances: new Map() };
  }

  const validEdges = allEdges.filter((e) => {
    if (allowedRelations && allowedRelations.size > 0 && !allowedRelations.has(e.relation)) {
      return false;
    }
    return nodeMap.has(e.sourceId) && nodeMap.has(e.targetId);
  });

  const distances = new Map<string, number>();
  distances.set(focusId, 0);
  const queue: string[] = [focusId];

  while (queue.length > 0) {
    const current = queue.shift()!;
    const dist = distances.get(current)!;
    if (dist >= maxDepth) continue;

    for (const edge of validEdges) {
      const neighbor =
        edge.sourceId === current
          ? edge.targetId
          : edge.targetId === current
            ? edge.sourceId
            : null;
      if (!neighbor) continue;
      if (distances.has(neighbor)) continue;

      const neighborNode = nodeMap.get(neighbor);
      if (!neighborNode) continue;
      if (
        allowedKinds &&
        allowedKinds.size > 0 &&
        neighbor !== focusId &&
        !allowedKinds.has(neighborNode.kind)
      ) {
        continue;
      }

      distances.set(neighbor, dist + 1);
      queue.push(neighbor);
    }
  }

  const includedIds = new Set(distances.keys());
  const nodes = Array.from(includedIds)
    .map((id) => nodeMap.get(id)!)
    .sort((a, b) => (distances.get(a.id) ?? 0) - (distances.get(b.id) ?? 0));

  const edges = validEdges.filter(
    (e) => includedIds.has(e.sourceId) && includedIds.has(e.targetId)
  );

  return { nodes, edges, distances };
}

export function findShortestPath(
  edges: GraphEdge[],
  startId: string,
  endId: string
): { nodeIds: string[]; edgeIds: string[] } | null {
  if (startId === endId) {
    return { nodeIds: [startId], edgeIds: [] };
  }

  const visited = new Set<string>([startId]);
  const parent = new Map<string, { prevNode: string; edgeId: string }>();
  const queue: string[] = [startId];

  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const edge of edges) {
      const next =
        edge.sourceId === current
          ? edge.targetId
          : edge.targetId === current
            ? edge.sourceId
            : null;
      if (!next || visited.has(next)) continue;

      visited.add(next);
      parent.set(next, { prevNode: current, edgeId: edge.id });

      if (next === endId) {
        const nodeIds: string[] = [endId];
        const edgeIds: string[] = [];
        let cursor = endId;
        while (cursor !== startId) {
          const step = parent.get(cursor)!;
          edgeIds.unshift(step.edgeId);
          nodeIds.unshift(step.prevNode);
          cursor = step.prevNode;
        }
        return { nodeIds, edgeIds };
      }
      queue.push(next);
    }
  }

  return null;
}

export function computeRadialLayout(
  nodes: GraphNodeView[],
  distances: Map<string, number>,
  focusId: string,
  width: number,
  height: number
): PositionedGraphNode[] {
  const cx = width / 2;
  const cy = height / 2;

  const rings = new Map<number, GraphNodeView[]>();
  for (const node of nodes) {
    const ring = node.id === focusId ? 0 : distances.get(node.id) ?? 1;
    const list = rings.get(ring) ?? [];
    list.push(node);
    rings.set(ring, list);
  }

  const positioned: PositionedGraphNode[] = [];
  const maxRx = Math.max(90, width * 0.5 - 92);
  const maxRy = Math.max(60, height * 0.5 - 32);

  for (const [ring, group] of rings.entries()) {
    if (ring === 0) {
      for (const n of group) {
        positioned.push({ ...n, x: cx, y: cy, ring: 0 });
      }
      continue;
    }

    const totalRings = Math.max(1, rings.size - 1);
    const ringFactor =
      totalRings === 1
        ? 0.88
        : 0.54 + ((ring - 1) / Math.max(1, totalRings - 1)) * 0.44;
    const rx = maxRx * ringFactor;
    const ry = maxRy * ringFactor;

    const startAngle = -Math.PI / 2 + (ring - 1) * 0.42;
    group.forEach((node, idx) => {
      const angle = startAngle + (idx / group.length) * Math.PI * 2;
      positioned.push({
        ...node,
        x: Math.round(cx + Math.cos(angle) * rx),
        y: Math.round(cy + Math.sin(angle) * ry),
        ring,
      });
    });
  }

  return positioned;
}

/**
 * Deterministic spring-repulsion force layout (seeded from radial coordinates, zero randomness).
 */
export function computeForceLayout(
  nodes: GraphNodeView[],
  edges: GraphEdge[],
  distances: Map<string, number>,
  focusId: string,
  width: number,
  height: number,
  iterations = 65
): PositionedGraphNode[] {
  const initial = computeRadialLayout(nodes, distances, focusId, width, height);
  if (initial.length <= 2) return initial;

  const pos = initial.map((n) => ({ ...n, vx: 0, vy: 0 }));
  const indexById = new Map(pos.map((n, idx) => [n.id, idx]));
  const cx = width / 2;
  const cy = height / 2;
  const padX = 96;
  const padY = 48;
  const idealEdgeLen = Math.max(135, Math.min(220, width / 4.2));

  for (let step = 0; step < iterations; step += 1) {
    // Repulsion between all pairs
    for (let i = 0; i < pos.length; i += 1) {
      for (let j = i + 1; j < pos.length; j += 1) {
        const dx = pos[j].x - pos[i].x || 0.5;
        const dy = pos[j].y - pos[i].y || 0.5;
        const distSq = Math.max(400, dx * dx + dy * dy);
        const dist = Math.sqrt(distSq);
        const repulse = 18000 / distSq;
        const fx = (dx / dist) * repulse;
        const fy = (dy / dist) * repulse;
        pos[i].vx -= fx;
        pos[i].vy -= fy;
        pos[j].vx += fx;
        pos[j].vy += fy;
      }
    }

    // Spring attraction along edges
    for (const edge of edges) {
      const si = indexById.get(edge.sourceId);
      const ti = indexById.get(edge.targetId);
      if (si === undefined || ti === undefined) continue;
      const dx = pos[ti].x - pos[si].x;
      const dy = pos[ti].y - pos[si].y;
      const dist = Math.max(1, Math.sqrt(dx * dx + dy * dy));
      const force = (dist - idealEdgeLen) * 0.035;
      const fx = (dx / dist) * force;
      const fy = (dy / dist) * force;
      pos[si].vx += fx;
      pos[si].vy += fy;
      pos[ti].vx -= fx;
      pos[ti].vy -= fy;
    }

    // Gentle centering + anchor focus node
    for (const node of pos) {
      if (node.id === focusId) {
        node.x = cx;
        node.y = cy;
        node.vx = 0;
        node.vy = 0;
        continue;
      }
      node.vx += (cx - node.x) * 0.008;
      node.vy += (cy - node.y) * 0.008;
      node.vx *= 0.78;
      node.vy *= 0.78;
      node.x = Math.max(padX, Math.min(width - padX, node.x + node.vx));
      node.y = Math.max(padY, Math.min(height - padY, node.y + node.vy));
    }
  }

  return pos.map(({ vx: _vx, vy: _vy, ...rest }) => ({
    ...rest,
    x: Math.round(rest.x),
    y: Math.round(rest.y),
  }));
}

/**
 * Spatial Cluster Layout grouping nodes into clean semantic quadrants by node kind.
 */
export function computeClusterLayout(
  nodes: GraphNodeView[],
  width: number,
  height: number
): PositionedGraphNode[] {
  const buckets = new Map<string, GraphNodeView[]>();
  for (const n of nodes) {
    const key = n.kind === 'knowledge' ? (n.category || 'knowledge') : n.kind;
    const arr = buckets.get(key) ?? [];
    arr.push(n);
    buckets.set(key, arr);
  }

  const keys = Array.from(buckets.keys()).sort();
  const cols = Math.max(1, Math.ceil(Math.sqrt(keys.length)));
  const rows = Math.max(1, Math.ceil(keys.length / cols));
  const cellW = (width - 120) / cols;
  const cellH = (height - 90) / rows;
  const positioned: PositionedGraphNode[] = [];

  keys.forEach((clusterKey, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const centerX = 60 + col * cellW + cellW / 2;
    const centerY = 45 + row * cellH + cellH / 2;
    const group = buckets.get(clusterKey) ?? [];
    const radiusX = Math.min(cellW * 0.34, 95);
    const radiusY = Math.min(cellH * 0.32, 62);

    group.forEach((node, nIdx) => {
      if (group.length === 1) {
        positioned.push({
          ...node,
          x: Math.round(centerX),
          y: Math.round(centerY),
          ring: 1,
          clusterLabel: clusterKey,
        });
      } else {
        const angle = -Math.PI / 2 + (nIdx / group.length) * Math.PI * 2;
        positioned.push({
          ...node,
          x: Math.round(centerX + Math.cos(angle) * radiusX),
          y: Math.round(centerY + Math.sin(angle) * radiusY),
          ring: 1,
          clusterLabel: clusterKey,
        });
      }
    });
  });

  return positioned;
}

export interface GraphGapReport {
  orphanNodes: GraphNodeView[];
  componentCount: number;
  suggestedBridges: Array<{
    sourceId: string;
    sourceLabel: string;
    targetId: string;
    targetLabel: string;
    reason: string;
  }>;
}

export function findGraphGaps(allNodes: GraphNodeView[], allEdges: GraphEdge[]): GraphGapReport {
  const adj = new Map<string, Set<string>>();
  for (const n of allNodes) adj.set(n.id, new Set());
  for (const e of allEdges) {
    if (adj.has(e.sourceId) && adj.has(e.targetId)) {
      adj.get(e.sourceId)!.add(e.targetId);
      adj.get(e.targetId)!.add(e.sourceId);
    }
  }

  const orphanNodes = allNodes.filter((n) => (adj.get(n.id)?.size ?? 0) === 0);

  // Connected components via BFS
  const visited = new Set<string>();
  const components: GraphNodeView[][] = [];
  const nodeById = new Map(allNodes.map((n) => [n.id, n]));

  for (const n of allNodes) {
    if (visited.has(n.id)) continue;
    const comp: GraphNodeView[] = [];
    const q = [n.id];
    visited.add(n.id);
    while (q.length > 0) {
      const cur = q.shift()!;
      const node = nodeById.get(cur);
      if (node) comp.push(node);
      for (const nxt of adj.get(cur) ?? []) {
        if (!visited.has(nxt)) {
          visited.add(nxt);
          q.push(nxt);
        }
      }
    }
    components.push(comp);
  }

  components.sort((a, b) => b.length - a.length);
  const mainHub = components[0]?.slice().sort((a, b) => b.degree - a.degree)[0];
  const suggestedBridges: GraphGapReport['suggestedBridges'] = [];

  if (mainHub) {
    for (const comp of components.slice(1, 5)) {
      const rep = comp[0];
      if (!rep || rep.id === mainHub.id) continue;
      suggestedBridges.push({
        sourceId: rep.id,
        sourceLabel: rep.label,
        targetId: mainHub.id,
        targetLabel: mainHub.label,
        reason:
          comp.length === 1
            ? 'Connect isolated orphan node into the primary workspace hub.'
            : `Bridge disconnected ${comp.length}-node cluster into main graph.`,
      });
    }
  }

  return {
    orphanNodes,
    componentCount: components.length,
    suggestedBridges,
  };
}

export function filterGraphByTimestamp(
  allNodes: GraphNodeView[],
  allEdges: GraphEdge[],
  cutoffIso: string | null
): { nodes: GraphNodeView[]; edges: GraphEdge[]; timelineStamps: string[] } {
  const stampSet = new Set<string>();
  for (const n of allNodes) {
    if (n.createdAt) stampSet.add(n.createdAt);
  }
  for (const e of allEdges) {
    if (e.createdAt) stampSet.add(e.createdAt);
  }
  const timelineStamps = Array.from(stampSet).sort();

  if (!cutoffIso) {
    return { nodes: allNodes, edges: allEdges, timelineStamps };
  }

  const cutoffMs = Date.parse(cutoffIso);
  if (Number.isNaN(cutoffMs)) {
    return { nodes: allNodes, edges: allEdges, timelineStamps };
  }

  const nodes = allNodes.filter((n) => !n.createdAt || Date.parse(n.createdAt) <= cutoffMs);
  const included = new Set(nodes.map((n) => n.id));
  const edges = allEdges.filter(
    (e) =>
      included.has(e.sourceId) &&
      included.has(e.targetId) &&
      (!e.createdAt || Date.parse(e.createdAt) <= cutoffMs)
  );

  return { nodes, edges, timelineStamps };
}
