import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Clock,
  Compass,
  GitBranch,
  Grid,
  Link2,
  List,
  Network,
  PinOff,
  Route,
  Search,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import {
  computeClusterLayout,
  computeForceLayout,
  computeRadialLayout,
  extractGraphNodes,
  filterGraphByTimestamp,
  findGraphGaps,
  findShortestPath,
  getFocusedNeighborhood,
} from '@craft/graph';
import type { EdgeRelationType, GraphEdge, GraphNodeKind } from '@craft/types';
import {
  EDGE_RELATIONS,
  EDGES_MANIFEST,
  formatShortDate,
  getScreenManifest,
} from '@craft/manifest';
import {
  CollectionDataGrid,
  EmptyState,
  ManifestScreenHeader,
  Modal,
} from '@craft/ui';

const NODE_KINDS: GraphNodeKind[] = ['knowledge', 'project', 'source', 'person', 'decision'];
const RELATIONS: readonly EdgeRelationType[] = EDGE_RELATIONS;
type LayoutMode = 'force' | 'cluster' | 'radial';

export function GraphScreen() {
  const {
    activeWorkspace,
    activeGraphFocusId,
    setActiveGraphFocusId,
    navigate,
    createGraphLink,
  } = useWorkspace();

  const rawNodes = useMemo(() => extractGraphNodes(activeWorkspace), [activeWorkspace]);

  // Time-travel evolution slider state
  const [timelineIdx, setTimelineIdx] = useState<number | null>(null);
  const fullTimeline = useMemo(
    () => filterGraphByTimestamp(rawNodes, activeWorkspace.edges, null).timelineStamps,
    [rawNodes, activeWorkspace.edges]
  );

  const activeCutoffIso = useMemo(() => {
    if (timelineIdx === null || fullTimeline.length === 0) return null;
    const clamped = Math.max(0, Math.min(fullTimeline.length - 1, timelineIdx));
    return clamped >= fullTimeline.length - 1 ? null : fullTimeline[clamped];
  }, [timelineIdx, fullTimeline]);

  const timeFiltered = useMemo(
    () => filterGraphByTimestamp(rawNodes, activeWorkspace.edges, activeCutoffIso),
    [rawNodes, activeWorkspace.edges, activeCutoffIso]
  );

  const allNodes = timeFiltered.nodes;
  const activeEdges = timeFiltered.edges;

  const defaultAnchor = useMemo(() => {
    if (activeGraphFocusId && allNodes.some((n) => n.id === activeGraphFocusId)) {
      return activeGraphFocusId;
    }
    return [...allNodes].sort((a, b) => b.degree - a.degree)[0]?.id ?? null;
  }, [allNodes, activeGraphFocusId]);

  const [depth, setDepth] = useState<1 | 2 | 3>(2);
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('force');
  const [viewMode, setViewMode] = useState<'graph' | 'table'>('graph');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedKinds, setSelectedKinds] = useState<Set<GraphNodeKind>>(new Set(NODE_KINDS));
  const [selectedRelations, setSelectedRelations] = useState<Set<EdgeRelationType>>(
    new Set(RELATIONS)
  );
  const [pathTargetId, setPathTargetId] = useState<string>('');
  const [zoom, setZoom] = useState<number>(1);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [showGapPanel, setShowGapPanel] = useState(false);
  const [linkModalOpen, setLinkModalOpen] = useState(false);

  // Interactive draggable / pinnable node positions
  const [pinnedPositions, setPinnedPositions] = useState<Record<string, { x: number; y: number }>>(
    {}
  );
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<{
    nodeId: string;
    startClientX: number;
    startClientY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);

  // Link creation modal state
  const [linkSourceId, setLinkSourceId] = useState('');
  const [linkTargetId, setLinkTargetId] = useState('');
  const [linkRelation, setLinkRelation] = useState<EdgeRelationType>('supports');
  const [linkEvidence, setLinkEvidence] = useState('');

  const neighborhood = useMemo(() => {
    if (!defaultAnchor) return null;
    return getFocusedNeighborhood(
      allNodes,
      activeEdges,
      defaultAnchor,
      depth,
      selectedKinds,
      selectedRelations
    );
  }, [allNodes, activeEdges, defaultAnchor, depth, selectedKinds, selectedRelations]);

  const gapReport = useMemo(
    () => findGraphGaps(allNodes, activeEdges),
    [allNodes, activeEdges]
  );

  const basePositioned = useMemo(() => {
    if (!neighborhood || !defaultAnchor) return [];
    if (layoutMode === 'force') {
      return computeForceLayout(
        neighborhood.nodes,
        neighborhood.edges,
        neighborhood.distances,
        defaultAnchor,
        920,
        540
      );
    }
    if (layoutMode === 'cluster') {
      return computeClusterLayout(neighborhood.nodes, 920, 540);
    }
    return computeRadialLayout(
      neighborhood.nodes,
      neighborhood.distances,
      defaultAnchor,
      920,
      540
    );
  }, [neighborhood, defaultAnchor, layoutMode]);

  const positioned = useMemo(
    () =>
      basePositioned.map((node) => {
        const pin = pinnedPositions[node.id];
        return pin ? { ...node, x: pin.x, y: pin.y } : node;
      }),
    [basePositioned, pinnedPositions]
  );

  const shortestPath = useMemo(() => {
    if (!defaultAnchor || !pathTargetId || pathTargetId === defaultAnchor) return null;
    return findShortestPath(activeEdges, defaultAnchor, pathTargetId);
  }, [activeEdges, defaultAnchor, pathTargetId]);

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return allNodes.filter((n) => n.label.toLowerCase().includes(q)).slice(0, 6);
  }, [allNodes, searchQuery]);

  const focusedNode = allNodes.find((n) => n.id === defaultAnchor) ?? null;
  const selectedEdge =
    activeEdges.find((e) => e.id === selectedEdgeId) ?? null;

  const clientToSvgCoords = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 460, y: 270 };
    const rect = svg.getBoundingClientRect();
    const x = ((clientX - rect.left) / Math.max(1, rect.width)) * 920;
    const y = ((clientY - rect.top) / Math.max(1, rect.height)) * 540;
    return {
      x: Math.round(Math.max(84, Math.min(836, x))),
      y: Math.round(Math.max(28, Math.min(512, y))),
    };
  };

  const handleNodePointerDown = (
    e: React.PointerEvent<SVGGElement>,
    nodeId: string,
    x: number,
    y: number
  ) => {
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    dragRef.current = {
      nodeId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originX: x,
      originY: y,
      moved: false,
    };
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = Math.abs(e.clientX - drag.startClientX);
    const dy = Math.abs(e.clientY - drag.startClientY);
    if (dx > 4 || dy > 4) {
      drag.moved = true;
      const pt = clientToSvgCoords(e.clientX, e.clientY);
      setPinnedPositions((prev) => ({ ...prev, [drag.nodeId]: pt }));
    }
  };

  const handleSvgPointerUp = () => {
    const drag = dragRef.current;
    if (!drag) return;
    const wasMoved = drag.moved;
    const clickedId = drag.nodeId;
    dragRef.current = null;
    if (!wasMoved) {
      setSelectedEdgeId(null);
      setActiveGraphFocusId(clickedId);
    }
  };

  const toggleKind = (kind: GraphNodeKind) => {
    setSelectedKinds((prev) => {
      const next = new Set(prev);
      if (next.has(kind)) next.delete(kind);
      else next.add(kind);
      return next;
    });
  };

  const toggleRelation = (rel: EdgeRelationType) => {
    setSelectedRelations((prev) => {
      const next = new Set(prev);
      if (next.has(rel)) next.delete(rel);
      else next.add(rel);
      return next;
    });
  };

  const handleCreateLink = (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkSourceId || !linkTargetId || linkSourceId === linkTargetId) return;
    createGraphLink(linkSourceId, linkTargetId, linkRelation, linkEvidence);
    setLinkModalOpen(false);
    setLinkEvidence('');
  };

  const openEntityScreen = (nodeId: string, kind: GraphNodeKind) => {
    if (kind === 'project') navigate('projects', { projectId: nodeId });
    else if (kind === 'source') navigate('sources');
    else navigate('knowledge_detail', { knowledgeId: nodeId });
  };

  const graphScreen = getScreenManifest('graph');
  const pinnedCount = Object.keys(pinnedPositions).length;

  return (
    <div className="space-y-4 pb-8">
      <ManifestScreenHeader
        screen={graphScreen}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {/* Layout Engine Switcher: Force | Cluster | Radial */}
            <div
              role="group"
              aria-label="Graph spatial layout engine"
              className="inline-flex border border-[var(--craft-border)] bg-[var(--craft-surface)] p-0.5"
            >
              {(
                [
                  { id: 'force' as LayoutMode, label: 'Force', icon: GitBranch },
                  { id: 'cluster' as LayoutMode, label: 'Cluster', icon: Grid },
                  { id: 'radial' as LayoutMode, label: 'Radial', icon: Compass },
                ] as const
              ).map((mode) => {
                const Icon = mode.icon;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => {
                      setLayoutMode(mode.id);
                      setViewMode('graph');
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap ${
                      layoutMode === mode.id && viewMode === 'graph'
                        ? 'bg-[var(--craft-surface-raised)] text-[var(--craft-accent)] font-semibold'
                        : 'text-[var(--craft-text-muted)] hover:text-[var(--craft-text)]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    {mode.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setViewMode(viewMode === 'graph' ? 'table' : 'graph')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[var(--craft-border)] bg-[var(--craft-surface)] text-xs font-medium text-[var(--craft-text-secondary)] hover:text-[var(--craft-text)] cursor-pointer whitespace-nowrap"
            >
              {viewMode === 'graph' ? (
                <>
                  <List className="h-3.5 w-3.5" aria-hidden="true" />
                  Table View
                </>
              ) : (
                <>
                  <Network className="h-3.5 w-3.5" aria-hidden="true" />
                  Canvas View
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowGapPanel((prev) => !prev)}
              aria-pressed={showGapPanel}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 border text-xs font-medium cursor-pointer whitespace-nowrap ${
                showGapPanel
                  ? 'border-[var(--craft-accent)] bg-[var(--craft-accent)]/15 text-[var(--craft-accent)]'
                  : 'border-[var(--craft-border)] bg-[var(--craft-surface)] text-[var(--craft-text-secondary)] hover:text-[var(--craft-text)]'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Gap Finder ({gapReport.orphanNodes.length + gapReport.suggestedBridges.length})
            </button>

            {allNodes.length >= 2 && (
              <button
                type="button"
                onClick={() => {
                  setLinkSourceId(defaultAnchor ?? allNodes[0].id);
                  setLinkTargetId(allNodes.find((n) => n.id !== defaultAnchor)?.id ?? allNodes[1].id);
                  setLinkModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[var(--craft-accent)] text-[var(--craft-accent-ink)] text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                Link Nodes
              </button>
            )}
          </div>
        }
      />

      {rawNodes.length === 0 || activeWorkspace.edges.length === 0 ? (
        <EmptyState
          title="Connections appear as knowledge grows."
          description="Start by compiling sources in Inbox and linking canonical concepts, projects, and evidence."
          actionLabel="Open Inbox"
          onAction={() => navigate('inbox')}
          secondaryActionLabel="Open Knowledge"
          onSecondaryAction={() => navigate('knowledge')}
        />
      ) : (
        <>
          {/* Graph Gap Finder Panel */}
          {showGapPanel && (
            <section
              aria-label="Graph Gap Finder"
              className="border border-[var(--craft-accent)]/60 bg-[var(--craft-surface)] p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-mono text-[11px] font-semibold tracking-[0.14em] text-[var(--craft-accent)]">
                  GRAPH GAP FINDER · {gapReport.componentCount} CONNECTED COMPONENT{gapReport.componentCount === 1 ? '' : 'S'} · {gapReport.orphanNodes.length} ORPHAN{gapReport.orphanNodes.length === 1 ? '' : 'S'}
                </p>
                <span className="font-mono text-[10px] text-[var(--craft-text-muted)]">
                  Bridge isolated notes into your primary knowledge cluster
                </span>
              </div>
              {gapReport.suggestedBridges.length === 0 ? (
                <p className="text-xs text-[var(--craft-lime)] font-mono">
                  All nodes are connected in a single cohesive knowledge graph.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {gapReport.suggestedBridges.map((bridge) => (
                    <div
                      key={`${bridge.sourceId}-${bridge.targetId}`}
                      className="border border-[var(--craft-border)] bg-[var(--craft-bg)] p-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-[var(--craft-text)] truncate">
                          {bridge.sourceLabel} → {bridge.targetLabel}
                        </p>
                        <p className="text-[11px] text-[var(--craft-text-muted)]">{bridge.reason}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          createGraphLink(
                            bridge.sourceId,
                            bridge.targetId,
                            'informs',
                            'Bridged via Graph Gap Finder'
                          )
                        }
                        className="shrink-0 px-2.5 py-1 border border-[var(--craft-accent)] font-mono text-[10px] text-[var(--craft-accent)] hover:bg-[var(--craft-accent)]/10 cursor-pointer whitespace-nowrap"
                      >
                        Bridge Link
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Controls Strip: Search Focus, Depth, Shortest Path */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 border border-[var(--craft-border)] bg-[var(--craft-surface)] p-3.5">
            <div className="md:col-span-4 relative">
              <label htmlFor="graph-node-search" className="block font-mono text-[10px] text-[var(--craft-text-muted)] mb-1">
                FOCUS ENTITY
              </label>
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-[var(--craft-text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  id="graph-node-search"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={focusedNode ? `Focused: ${focusedNode.label}` : 'Search node to focus...'}
                  className="w-full border border-[var(--craft-border)] bg-[var(--craft-bg)] pl-8 pr-2.5 py-1.5 text-xs text-[var(--craft-text)]"
                />
              </div>
              {searchMatches.length > 0 && (
                <div className="absolute left-0 right-0 top-full z-20 mt-1 border border-[var(--craft-border-strong)] bg-[var(--craft-surface-raised)] shadow-xl">
                  {searchMatches.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setActiveGraphFocusId(m.id);
                        setSearchQuery('');
                      }}
                      className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-[var(--craft-surface-soft)] cursor-pointer"
                    >
                      <span className="truncate font-medium text-[var(--craft-text)]">{m.label}</span>
                      <span className="font-mono text-[10px] text-[var(--craft-text-muted)] shrink-0 ml-2">
                        {m.kind}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="md:col-span-3">
              <span className="block font-mono text-[10px] text-[var(--craft-text-muted)] mb-1">
                EXPLORATION DEPTH
              </span>
              <div className="flex items-center gap-1">
                {([1, 2, 3] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDepth(d)}
                    className={`flex-1 py-1.5 font-mono text-xs border cursor-pointer ${
                      depth === d
                        ? 'border-[var(--craft-accent)] bg-[var(--craft-surface-raised)] text-[var(--craft-text)] font-semibold'
                        : 'border-[var(--craft-border)] text-[var(--craft-text-secondary)] hover:text-[var(--craft-text)]'
                    }`}
                  >
                    {d} hop{d > 1 ? 's' : ''}
                  </button>
                ))}
              </div>
            </div>

            <div className="md:col-span-5">
              <label htmlFor="graph-path-target" className="flex items-center gap-1.5 font-mono text-[10px] text-[var(--craft-text-muted)] mb-1">
                <Route className="h-3 w-3 text-[var(--craft-accent)]" />
                HIGHLIGHT SHORTEST PATH FROM FOCUSED NODE
              </label>
              <select
                id="graph-path-target"
                value={pathTargetId}
                onChange={(e) => {
                  setPathTargetId(e.target.value);
                  if (e.target.value && depth < 2) setDepth(2);
                }}
                className="w-full border border-[var(--craft-border)] bg-[var(--craft-bg)] px-2.5 py-1.5 text-xs text-[var(--craft-text)]"
              >
                <option value="">Off — select target node to trace path...</option>
                {allNodes
                  .filter((n) => n.id !== defaultAnchor)
                  .map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.label} ({n.kind})
                    </option>
                  ))}
              </select>
            </div>
          </div>

          {/* Time-Travel Graph Evolution Scrubber */}
          {fullTimeline.length > 1 && (
            <div className="border border-[var(--craft-border)] bg-[var(--craft-surface)] px-4 py-2.5 flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1.5 font-mono text-[10px] text-[var(--craft-text-muted)] shrink-0">
                <Clock className="h-3.5 w-3.5 text-[var(--craft-accent)]" aria-hidden="true" />
                <span>TIME-TRAVEL EVOLUTION</span>
              </div>
              <input
                type="range"
                aria-label="Graph evolution timeline scrubber"
                min={0}
                max={fullTimeline.length - 1}
                value={timelineIdx === null ? fullTimeline.length - 1 : timelineIdx}
                onChange={(e) => setTimelineIdx(Number(e.target.value))}
                className="flex-1 min-w-[160px] accent-[var(--craft-accent)] cursor-pointer"
              />
              <span className="font-mono text-[11px] text-[var(--craft-text)] tabular-nums shrink-0">
                {activeCutoffIso
                  ? `Snapshot: ${formatShortDate(activeCutoffIso)} (${allNodes.length}n · ${activeEdges.length}e)`
                  : `Live (${rawNodes.length}n · ${activeWorkspace.edges.length}e)`}
              </span>
              {activeCutoffIso && (
                <button
                  type="button"
                  onClick={() => setTimelineIdx(null)}
                  className="font-mono text-[10px] text-[var(--craft-accent)] hover:underline cursor-pointer"
                >
                  Return to Live
                </button>
              )}
            </div>
          )}

          {/* Node & Edge Type Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 text-[11px]">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-[10px] text-[var(--craft-text-muted)] mr-1">NODES:</span>
              {NODE_KINDS.map((kind) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => toggleKind(kind)}
                  className={`px-2 py-1 border font-mono text-[10px] cursor-pointer ${
                    selectedKinds.has(kind)
                      ? 'border-[var(--craft-border-strong)] bg-[var(--craft-surface-raised)] text-[var(--craft-text)]'
                      : 'border-[var(--craft-border)] text-[var(--craft-text-muted)] opacity-50'
                  }`}
                >
                  {kind}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-[10px] text-[var(--craft-text-muted)] mr-1">EDGES:</span>
              {RELATIONS.map((rel) => (
                <button
                  key={rel}
                  type="button"
                  onClick={() => toggleRelation(rel)}
                  className={`px-2 py-1 border font-mono text-[10px] cursor-pointer ${
                    selectedRelations.has(rel)
                      ? 'border-[var(--craft-border-strong)] bg-[var(--craft-surface-raised)] text-[var(--craft-text)]'
                      : 'border-[var(--craft-border)] text-[var(--craft-text-muted)] opacity-50'
                  }`}
                >
                  {rel.replace(/_/g, ' ')}
                </button>
              ))}
            </div>
          </div>

          {pathTargetId && (
            <div className="border border-[var(--craft-accent)] bg-[var(--craft-surface-raised)] px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
              {shortestPath ? (
                <p className="text-[var(--craft-text)]">
                  <span className="font-mono text-[10px] text-[var(--craft-accent)] mr-2">
                    SHORTEST PATH ({shortestPath.edgeIds.length} HOP{shortestPath.edgeIds.length === 1 ? '' : 'S'}):
                  </span>
                  {shortestPath.nodeIds
                    .map((id) => allNodes.find((n) => n.id === id)?.label ?? id)
                    .join('  →  ')}
                </p>
              ) : (
                <p className="text-[var(--craft-text-secondary)]">
                  No stored path connects these two nodes under current edges.
                </p>
              )}
              <button
                type="button"
                onClick={() => setPathTargetId('')}
                className="font-mono text-[11px] text-[var(--craft-text-muted)] hover:text-[var(--craft-text)] cursor-pointer"
              >
                Clear path
              </button>
            </div>
          )}

          {/* Interactive Spatial Canvas + Node/Edge Evidence Inspector OR Table View */}
          {viewMode === 'graph' ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
              <div
                data-testid="graph-canvas"
                className="lg:col-span-8 border border-[var(--craft-border)] bg-[var(--craft-surface)] craft-grid-bg relative overflow-hidden"
              >
                <div className="absolute left-3 top-3 z-10 font-mono text-[10px] text-[var(--craft-text-muted)] bg-[var(--craft-surface)]/95 border border-[var(--craft-border)] px-2 py-1">
                  Drag nodes to pin · Click edges for evidence · Layout: {layoutMode}
                </div>

                <div className="absolute right-3 top-3 z-10 flex items-center gap-1 bg-[var(--craft-surface)] border border-[var(--craft-border)] p-1">
                  {pinnedCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setPinnedPositions({})}
                      aria-label="Reset pinned nodes"
                      className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-mono text-[var(--craft-accent)] hover:bg-[var(--craft-surface-raised)] cursor-pointer"
                    >
                      <PinOff className="h-3 w-3" />
                      Reset Pins ({pinnedCount})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(1.4, Number((z + 0.15).toFixed(2))))}
                    aria-label="Zoom in graph"
                    className="p-1.5 text-[var(--craft-text-secondary)] hover:text-[var(--craft-text)] cursor-pointer"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(0.7, Number((z - 0.15).toFixed(2))))}
                    aria-label="Zoom out graph"
                    className="p-1.5 text-[var(--craft-text-secondary)] hover:text-[var(--craft-text)] cursor-pointer"
                  >
                    <ZoomOut className="h-3.5 w-3.5" />
                  </button>
                  <span className="font-mono text-[10px] px-1.5 text-[var(--craft-text-muted)]">
                    {Math.round(zoom * 100)}%
                  </span>
                </div>

                <div className="overflow-auto">
                  <svg
                    ref={svgRef}
                    viewBox="0 0 920 540"
                    onPointerMove={handleSvgPointerMove}
                    onPointerUp={handleSvgPointerUp}
                    onPointerLeave={handleSvgPointerUp}
                    style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
                    className="w-full h-[460px] md:h-[520px] min-w-[600px] select-none touch-none transition-transform duration-150"
                    role="img"
                    aria-label={`Interactive ${layoutMode} knowledge graph centered on ${focusedNode?.label ?? 'entity'}`}
                  >
                    {neighborhood?.edges.map((edge) => {
                      const src = positioned.find((n) => n.id === edge.sourceId);
                      const tgt = positioned.find((n) => n.id === edge.targetId);
                      if (!src || !tgt) return null;
                      const isPathEdge = shortestPath?.edgeIds.includes(edge.id) ?? false;
                      const isSelected = selectedEdgeId === edge.id;
                      const mx = (src.x + tgt.x) / 2;
                      const my = (src.y + tgt.y) / 2;
                      const relText = edge.relation.replace(/_/g, ' ');
                      const pillW = Math.max(46, relText.length * 6.2 + 12);
                      return (
                        <g
                          key={edge.id}
                          onClick={(ev) => {
                            ev.stopPropagation();
                            setSelectedEdgeId(isSelected ? null : edge.id);
                          }}
                          className="cursor-pointer"
                        >
                          {/* Wider transparent hit target for effortless edge inspection */}
                          <line
                            x1={src.x}
                            y1={src.y}
                            x2={tgt.x}
                            y2={tgt.y}
                            stroke="transparent"
                            strokeWidth={12}
                          />
                          <line
                            x1={src.x}
                            y1={src.y}
                            x2={tgt.x}
                            y2={tgt.y}
                            stroke={
                              isSelected || isPathEdge
                                ? 'var(--craft-accent)'
                                : edge.relation === 'contradicts'
                                  ? 'var(--craft-danger)'
                                  : 'var(--craft-border-strong)'
                            }
                            strokeWidth={isSelected || isPathEdge ? 2.6 : 1.3}
                            strokeDasharray={edge.relation === 'references' ? '5 3' : undefined}
                          />
                          <rect
                            x={mx - pillW / 2}
                            y={my - 14}
                            width={pillW}
                            height={15}
                            rx={2}
                            fill={isSelected ? 'var(--craft-accent)' : 'var(--craft-surface)'}
                            fillOpacity={0.96}
                            stroke={isSelected ? 'var(--craft-accent)' : 'var(--craft-border)'}
                            strokeWidth={0.7}
                          />
                          <text
                            x={mx}
                            y={my - 3.5}
                            textAnchor="middle"
                            fill={
                              isSelected
                                ? 'var(--craft-accent-ink)'
                                : isPathEdge
                                  ? 'var(--craft-accent)'
                                  : 'var(--craft-text-muted)'
                            }
                            fontSize="9.5"
                            fontWeight={isSelected || isPathEdge ? '600' : '400'}
                            fontFamily="var(--font-mono)"
                          >
                            {relText}
                          </text>
                        </g>
                      );
                    })}

                    {positioned.map((node) => {
                      const isFocus = node.id === defaultAnchor;
                      const isOnPath = shortestPath?.nodeIds.includes(node.id) ?? false;
                      const isPinned = Boolean(pinnedPositions[node.id]);
                      return (
                        <g
                          key={node.id}
                          transform={`translate(${node.x}, ${node.y})`}
                          onPointerDown={(ev) => handleNodePointerDown(ev, node.id, node.x, node.y)}
                          className="cursor-grab active:cursor-grabbing"
                        >
                          <rect
                            x={-78}
                            y={-21}
                            width={156}
                            height={42}
                            rx={2}
                            fill={
                              isFocus
                                ? 'var(--craft-paper)'
                                : 'var(--craft-surface-raised)'
                            }
                            stroke={
                              isFocus || isOnPath
                                ? 'var(--craft-accent)'
                                : node.kind === 'project'
                                  ? 'var(--craft-lime)'
                                  : 'var(--craft-border-strong)'
                            }
                            strokeWidth={isFocus || isOnPath ? 2 : 1}
                          />
                          {isPinned && (
                            <circle cx={70} cy={-13} r={3.2} fill="var(--craft-accent)" />
                          )}
                          <text
                            x={0}
                            y={-3}
                            textAnchor="middle"
                            fill={isFocus ? 'var(--craft-paper-text)' : 'var(--craft-text)'}
                            fontSize="11"
                            fontWeight={isFocus ? '700' : '500'}
                            fontFamily="var(--font-sans)"
                          >
                            {node.label.length > 21 ? `${node.label.slice(0, 19)}...` : node.label}
                          </text>
                          <text
                            x={0}
                            y={12}
                            textAnchor="middle"
                            fill={isFocus ? 'var(--craft-paper-muted)' : 'var(--craft-text-muted)'}
                            fontSize="8.5"
                            fontFamily="var(--font-mono)"
                          >
                            {node.clusterLabel ? `${node.clusterLabel} · ` : `${node.kind} · `}
                            {node.degree}e
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
              </div>

              {/* Graph Node OR Clicked Edge Evidence Inspector */}
              <div className="lg:col-span-4 border border-[var(--craft-border)] bg-[var(--craft-surface)] p-4 flex flex-col justify-between gap-4">
                {selectedEdge ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-mono text-[10px] tracking-[0.12em] text-[var(--craft-accent)]">
                        EDGE EVIDENCE INSPECTOR
                      </p>
                      <button
                        type="button"
                        onClick={() => setSelectedEdgeId(null)}
                        className="font-mono text-[10px] text-[var(--craft-text-muted)] hover:text-[var(--craft-text)] cursor-pointer"
                      >
                        Close Edge
                      </button>
                    </div>
                    <div className="border border-[var(--craft-border)] bg-[var(--craft-bg)] p-3 space-y-2">
                      <p className="font-mono text-[11px] uppercase text-[var(--craft-lime)] font-semibold">
                        {selectedEdge.relation.replace(/_/g, ' ')}
                      </p>
                      <p className="text-xs text-[var(--craft-text)]">
                        <strong>
                          {allNodes.find((n) => n.id === selectedEdge.sourceId)?.label ??
                            selectedEdge.sourceId}
                        </strong>{' '}
                        →{' '}
                        <strong>
                          {allNodes.find((n) => n.id === selectedEdge.targetId)?.label ??
                            selectedEdge.targetId}
                        </strong>
                      </p>
                      <p className="text-xs leading-relaxed text-[var(--craft-text-secondary)]">
                        {selectedEdge.evidenceNote}
                      </p>
                      <p className="font-mono text-[10px] text-[var(--craft-text-muted)]">
                        Recorded: {formatShortDate(selectedEdge.createdAt)}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveGraphFocusId(selectedEdge.sourceId);
                          setSelectedEdgeId(null);
                        }}
                        className="px-2.5 py-1.5 border border-[var(--craft-border-strong)] text-xs text-[var(--craft-text)] hover:border-[var(--craft-accent)] cursor-pointer"
                      >
                        Focus Source
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveGraphFocusId(selectedEdge.targetId);
                          setSelectedEdgeId(null);
                        }}
                        className="px-2.5 py-1.5 border border-[var(--craft-border-strong)] text-xs text-[var(--craft-text)] hover:border-[var(--craft-accent)] cursor-pointer"
                      >
                        Focus Target
                      </button>
                    </div>
                  </div>
                ) : focusedNode && neighborhood ? (
                  <div className="space-y-3">
                    <div>
                      <p className="font-mono text-[10px] tracking-[0.12em] text-[var(--craft-accent)]">
                        FOCUSED NODE · {focusedNode.kind.toUpperCase()}
                      </p>
                      <h2 className="mt-1 font-display text-xl font-bold text-[var(--craft-text)]">
                        {focusedNode.label}
                      </h2>
                      <p className="mt-1 font-mono text-[11px] text-[var(--craft-text-muted)]">
                        {neighborhood.nodes.length} nodes · {neighborhood.edges.length} edges within {depth} hop{depth > 1 ? 's' : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => openEntityScreen(focusedNode.id, focusedNode.kind)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[var(--craft-accent)] text-[var(--craft-accent-ink)] text-xs font-semibold cursor-pointer"
                      >
                        Open Detail
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                      {depth < 3 && (
                        <button
                          type="button"
                          onClick={() => setDepth((d) => (d < 3 ? ((d + 1) as 1 | 2 | 3) : 3))}
                          className="px-3 py-1.5 border border-[var(--craft-border-strong)] text-xs text-[var(--craft-text)] hover:bg-[var(--craft-surface-raised)] cursor-pointer"
                        >
                          Expand Neighbors
                        </button>
                      )}
                    </div>

                    <div className="border-t border-[var(--craft-border)] pt-3">
                      <p className="font-mono text-[10px] tracking-[0.12em] text-[var(--craft-text-muted)] mb-2">
                        DIRECT RELATIONSHIPS
                      </p>
                      <div className="space-y-2 max-h-[280px] overflow-y-auto pr-1">
                        {activeEdges
                          .filter(
                            (e) => e.sourceId === focusedNode.id || e.targetId === focusedNode.id
                          )
                          .map((edge) => {
                            const otherId =
                              edge.sourceId === focusedNode.id ? edge.targetId : edge.sourceId;
                            const other = allNodes.find((n) => n.id === otherId);
                            return (
                              <button
                                key={edge.id}
                                type="button"
                                onClick={() => setSelectedEdgeId(edge.id)}
                                className="block w-full text-left border border-[var(--craft-border)] bg-[var(--craft-surface-raised)] p-2.5 hover:border-[var(--craft-accent)] cursor-pointer"
                              >
                                <p className="font-mono text-[10px] text-[var(--craft-lime)]">
                                  {edge.relation.replace(/_/g, ' ')}
                                </p>
                                <p className="mt-0.5 text-xs font-semibold text-[var(--craft-text)]">
                                  {other?.label ?? otherId}
                                </p>
                                <p className="mt-0.5 text-[11px] text-[var(--craft-text-muted)]">
                                  {edge.evidenceNote}
                                </p>
                              </button>
                            );
                          })}
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          ) : (
            <CollectionDataGrid<GraphEdge>
              manifest={EDGES_MANIFEST}
              records={neighborhood?.edges ?? []}
              renderCell={(field, edge) => {
                if (field.name === 'sourceId') {
                  const src = allNodes.find((n) => n.id === edge.sourceId);
                  return (
                    <button
                      type="button"
                      onClick={() => src && setActiveGraphFocusId(src.id)}
                      className="font-medium text-[var(--craft-text)] hover:text-[var(--craft-accent)] cursor-pointer"
                    >
                      {src?.label ?? edge.sourceId}
                    </button>
                  );
                }
                if (field.name === 'targetId') {
                  const tgt = allNodes.find((n) => n.id === edge.targetId);
                  return (
                    <button
                      type="button"
                      onClick={() => tgt && setActiveGraphFocusId(tgt.id)}
                      className="font-medium text-[var(--craft-text)] hover:text-[var(--craft-accent)] cursor-pointer"
                    >
                      {tgt?.label ?? edge.targetId}
                    </button>
                  );
                }
                return undefined;
              }}
            />
          )}
        </>
      )}

      {/* Link Nodes Modal */}
      <Modal
        open={linkModalOpen}
        title="Store Graph Relationship"
        subtitle="Connect two entities with an explicit relationship type and evidence note."
        onClose={() => setLinkModalOpen(false)}
      >
        <form onSubmit={handleCreateLink} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="link-source" className="block font-mono text-[10px] text-[var(--craft-text-muted)] mb-1">
                SOURCE NODE
              </label>
              <select
                id="link-source"
                value={linkSourceId}
                onChange={(e) => setLinkSourceId(e.target.value)}
                className="w-full border border-[var(--craft-border)] bg-[var(--craft-bg)] px-3 py-2 text-xs text-[var(--craft-text)]"
              >
                {allNodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.label} ({n.kind})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="link-target" className="block font-mono text-[10px] text-[var(--craft-text-muted)] mb-1">
                TARGET NODE
              </label>
              <select
                id="link-target"
                value={linkTargetId}
                onChange={(e) => setLinkTargetId(e.target.value)}
                className="w-full border border-[var(--craft-border)] bg-[var(--craft-bg)] px-3 py-2 text-xs text-[var(--craft-text)]"
              >
                {allNodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.label} ({n.kind})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="link-rel" className="block font-mono text-[10px] text-[var(--craft-text-muted)] mb-1">
              RELATIONSHIP TYPE
            </label>
            <select
              id="link-rel"
              value={linkRelation}
              onChange={(e) => setLinkRelation(e.target.value as EdgeRelationType)}
              className="w-full border border-[var(--craft-border)] bg-[var(--craft-bg)] px-3 py-2 text-xs text-[var(--craft-text)]"
            >
              {RELATIONS.map((r) => (
                <option key={r} value={r}>
                  {r.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="link-evidence" className="block font-mono text-[10px] text-[var(--craft-text-muted)] mb-1">
              EVIDENCE NOTE
            </label>
            <input
              id="link-evidence"
              type="text"
              value={linkEvidence}
              onChange={(e) => setLinkEvidence(e.target.value)}
              placeholder="Why does this relationship exist?"
              className="w-full border border-[var(--craft-border)] bg-[var(--craft-bg)] px-3 py-2 text-xs text-[var(--craft-text)]"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setLinkModalOpen(false)}
              className="px-4 py-2 border border-[var(--craft-border)] text-xs text-[var(--craft-text-secondary)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={linkSourceId === linkTargetId}
              className="px-4 py-2 bg-[var(--craft-accent)] text-[var(--craft-accent-ink)] text-xs font-semibold disabled:opacity-40 cursor-pointer"
            >
              Save Link
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
