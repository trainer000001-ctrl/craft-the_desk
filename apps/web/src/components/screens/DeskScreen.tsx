import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Check,
  Network,
  X,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import {
  computeRadialLayout,
  extractGraphNodes,
  getFocusedNeighborhood,
} from '@craft/graph';
import {
  formatCategoryLabel,
  formatEditorialDate,
  formatShortDate,
  formatStatusLabel,
  getScreenManifest,
} from '@craft/manifest';
import { UniversalCapture } from '../capture/UniversalCapture';
import { EmptyState, ManifestScreenHeader } from '@craft/ui';

export function DeskScreen() {
  const {
    activeWorkspace,
    navigate,
    openInspector,
    handleAgentApproval,
    setCaptureModalOpen,
  } = useWorkspace();

  const [previewFocusId, setPreviewFocusId] = useState<string | null>(null);

  const pendingApprovals = activeWorkspace.agentApprovals.filter(
    (a) => a.status === 'pending'
  );
  const inboxQueue = activeWorkspace.inbox.slice(0, 5);
  const recentActivity = activeWorkspace.activity.slice(0, 6);

  // Real relationship preview graph (derived strictly from stored edges)
  const graphPreview = useMemo(() => {
    const allNodes = extractGraphNodes(activeWorkspace);
    if (allNodes.length === 0 || activeWorkspace.edges.length === 0) return null;

    const anchorId =
      (previewFocusId && allNodes.some((n) => n.id === previewFocusId)
        ? previewFocusId
        : null) ??
      [...allNodes].sort((a, b) => b.degree - a.degree)[0]?.id;

    if (!anchorId) return null;
    const neighborhood = getFocusedNeighborhood(allNodes, activeWorkspace.edges, anchorId, 1);
    const positioned = computeRadialLayout(
      neighborhood.nodes,
      neighborhood.distances,
      anchorId,
      820,
      260
    );
    return { anchorId, positioned, edges: neighborhood.edges };
  }, [activeWorkspace, previewFocusId]);

  const primaryProject = activeWorkspace.projects[0] ?? null;
  const secondaryProjects = activeWorkspace.projects.slice(1, 3);

  const deskScreen = getScreenManifest('desk');

  return (
    <div className="space-y-6 pb-8">
      {/* 1. Manifest-Driven Editorial Header */}
      <ManifestScreenHeader
        screen={deskScreen}
        kicker={`${activeWorkspace.code} / ${activeWorkspace.name.toUpperCase()} / ${formatEditorialDate()}`}
        actions={
          <div className="flex flex-wrap items-center gap-x-4 sm:gap-x-5 gap-y-1.5 font-mono text-xs tabular-nums text-[var(--craft-text-secondary)]">
            <span>
              <strong className="text-[var(--craft-text)]">{activeWorkspace.knowledge.length}</strong> pages
            </span>
            <span aria-hidden="true" className="hidden sm:inline text-[var(--craft-border-strong)]">/</span>
            <span>
              <strong className="text-[var(--craft-text)]">{activeWorkspace.edges.length}</strong> links
            </span>
            <span aria-hidden="true" className="hidden sm:inline text-[var(--craft-border-strong)]">/</span>
            <span>
              <strong className={activeWorkspace.inbox.length > 0 ? 'text-[var(--craft-lime)]' : 'text-[var(--craft-text)]'}>
                {activeWorkspace.inbox.length}
              </strong>{' '}
              in inbox
            </span>
            <span aria-hidden="true" className="hidden sm:inline text-[var(--craft-border-strong)]">/</span>
            <span>
              <strong className={pendingApprovals.length > 0 ? 'text-[var(--craft-accent)]' : 'text-[var(--craft-text)]'}>
                {pendingApprovals.length}
              </strong>{' '}
              approval{pendingApprovals.length === 1 ? '' : 's'}
            </span>
          </div>
        }
      />

      {/* 2. Universal Capture */}
      <UniversalCapture />

      {/* 3. Asymmetric Row 1: 8 / 4 — Continue Working & Incoming / Inbox */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left 8 Columns: Continue Working (Editorial Paper spotlight + compact list) */}
        <section aria-label="Continue Working" className="lg:col-span-8 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-mono text-[11px] font-semibold tracking-[0.14em] text-[var(--craft-text-muted)]">
              CONTINUE WORKING
            </h2>
            <button
              type="button"
              onClick={() => navigate('projects')}
              className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--craft-text-secondary)] hover:text-[var(--craft-accent)] cursor-pointer"
            >
              All projects ({activeWorkspace.projects.length})
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>

          {!primaryProject ? (
            <EmptyState
              title="Nothing in focus yet."
              description="Connect an existing project or create a workspace context to anchor related knowledge, decisions, and sources."
              actionLabel="Create Project Context"
              onAction={() => navigate('projects')}
            />
          ) : (
            <div className="space-y-3">
              {/* Editorial Paper High-Contrast Spotlight for primary active project */}
              <article className="bg-[var(--craft-paper)] text-[var(--craft-paper-text)] p-5 md:p-6 border border-[var(--craft-border-strong)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-medium opacity-75">
                    {primaryProject.code} · {primaryProject.status.toUpperCase()} · Updated {formatShortDate(primaryProject.lastActivityAt)}
                  </span>
                  <button
                    type="button"
                    onClick={() => navigate('projects', { projectId: primaryProject.id })}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[var(--craft-accent)] text-[var(--craft-accent-ink)] text-xs font-semibold hover:opacity-90 cursor-pointer whitespace-nowrap"
                  >
                    Continue
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                <h3 className="mt-3 font-display text-2xl font-bold tracking-tight">
                  {primaryProject.name}
                </h3>
                <p className="mt-2 text-sm leading-relaxed opacity-85 max-w-2xl">
                  {primaryProject.currentState}
                </p>

                <div className="mt-4 pt-3.5 border-t border-current/15 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
                  <span className="font-mono text-[11px] opacity-70">LINKED KNOWLEDGE:</span>
                  {primaryProject.knowledgeIds.slice(0, 3).map((kid) => {
                    const k = activeWorkspace.knowledge.find((item) => item.id === kid);
                    if (!k) return null;
                    return (
                      <button
                        key={kid}
                        type="button"
                        onClick={() => navigate('knowledge_detail', { knowledgeId: k.id })}
                        className="underline underline-offset-4 decoration-current/40 hover:decoration-current font-medium cursor-pointer"
                      >
                        {k.title}
                      </button>
                    );
                  })}
                </div>
              </article>

              {/* Compact Secondary Project Rows */}
              {secondaryProjects.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {secondaryProjects.map((proj) => {
                    const openTasks = proj.tasks.filter((t) => t.status !== 'done').length;
                    return (
                      <article
                        key={proj.id}
                        className="border border-[var(--craft-border)] bg-[var(--craft-surface)] p-4 flex flex-col justify-between gap-3 hover:border-[var(--craft-border-strong)]"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-[var(--craft-text-muted)]">
                            <span>{proj.code} · {proj.status}</span>
                            <span>{openTasks} open task{openTasks === 1 ? '' : 's'}</span>
                          </div>
                          <h3 className="mt-1.5 font-display text-base font-semibold text-[var(--craft-text)]">
                            {proj.name}
                          </h3>
                          <p className="mt-1 text-xs leading-relaxed text-[var(--craft-text-secondary)] line-clamp-2">
                            {proj.description}
                          </p>
                        </div>

                        <div className="flex items-center justify-between pt-2 border-t border-[var(--craft-border)] text-xs">
                          <span className="font-mono text-[11px] text-[var(--craft-text-muted)]">
                            {proj.knowledgeIds.length} page{proj.knowledgeIds.length === 1 ? '' : 's'} · {proj.decisions.length} decision{proj.decisions.length === 1 ? '' : 's'}
                          </span>
                          <button
                            type="button"
                            onClick={() => navigate('projects', { projectId: proj.id })}
                            className="inline-flex items-center gap-1 font-medium text-[var(--craft-accent)] hover:underline cursor-pointer"
                          >
                            Resume
                            <ArrowRight className="h-3 w-3" />
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Right 4 Columns: Incoming / Inbox Stack */}
        <section aria-label="Incoming Inbox Queue" className="lg:col-span-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-mono text-[11px] font-semibold tracking-[0.14em] text-[var(--craft-text-muted)]">
              INCOMING / INBOX
            </h2>
            <button
              type="button"
              onClick={() => navigate('inbox')}
              className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--craft-text-secondary)] hover:text-[var(--craft-accent)] cursor-pointer"
            >
              Open queue ({activeWorkspace.inbox.length})
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>

          {inboxQueue.length === 0 ? (
            <EmptyState
              title="Inbox clear."
              description="Everything captured has been compiled or triaged. Drop a link or thought above to stage a new source."
              actionLabel="Quick Capture"
              onAction={() => setCaptureModalOpen(true)}
            />
          ) : (
            <div className="border border-[var(--craft-border)] bg-[var(--craft-surface)] divide-y divide-[var(--craft-border)]">
              {inboxQueue.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate('inbox', { inboxId: item.id })}
                  className="block w-full p-3.5 text-left hover:bg-[var(--craft-surface-raised)] cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                    <span
                      className={
                        item.status === 'failed'
                          ? 'text-[var(--craft-danger)] font-medium'
                          : item.status === 'needs_attention'
                            ? 'text-[var(--craft-accent)] font-medium'
                            : item.status === 'ready_for_review'
                              ? 'text-[var(--craft-lime)] font-medium'
                              : 'text-[var(--craft-text-muted)]'
                      }
                    >
                      {formatStatusLabel(item.status)}
                    </span>
                    <span className="text-[var(--craft-text-muted)]">
                      {item.type} · {formatShortDate(item.receivedAt)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-medium text-[var(--craft-text)] leading-snug line-clamp-2">
                    {item.title}
                  </p>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-[var(--craft-text-muted)]">
                    <span>Suggested: {formatCategoryLabel(item.suggestedCategory)}</span>
                    {(item.duplicateWarning || item.conflictWarning) && (
                      <span className="inline-flex items-center gap-1 text-[var(--craft-warn)]">
                        <AlertTriangle className="h-3 w-3" />
                        Review
                      </span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* 4. Asymmetric Row 2: 7 / 5 — Brain Activity & Agents at Work */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left 7 Columns: Brain Activity Timeline */}
        <section aria-label="Brain Activity" className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-mono text-[11px] font-semibold tracking-[0.14em] text-[var(--craft-text-muted)]">
              BRAIN ACTIVITY
            </h2>
            <button
              type="button"
              onClick={() => navigate('activity')}
              className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--craft-text-secondary)] hover:text-[var(--craft-accent)] cursor-pointer"
            >
              Full audit log
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>

          {recentActivity.length === 0 ? (
            <EmptyState
              title="No recorded changes yet."
              description="Knowledge updates, source indexing, contradictions, and human approvals appear here chronologically."
            />
          ) : (
            <ol className="border border-[var(--craft-border)] bg-[var(--craft-surface)] divide-y divide-[var(--craft-border)]">
              {recentActivity.map((ev) => (
                <li key={ev.id} className="p-3.5 flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[10px] text-[var(--craft-text-muted)]">
                      <span className={ev.actorType === 'agent' ? 'text-[var(--craft-accent)]' : 'text-[var(--craft-text)]'}>
                        {ev.actorName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{ev.type.replace(/_/g, ' ')}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatShortDate(ev.timestamp)}</span>
                    </div>
                    <p className="mt-1 text-xs font-medium text-[var(--craft-text)]">
                      {ev.summary}
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--craft-text-secondary)]">
                      {ev.detail}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (ev.targetType === 'knowledge') {
                        navigate('knowledge_detail', { knowledgeId: ev.targetId });
                      } else if (ev.targetType === 'project') {
                        navigate('projects', { projectId: ev.targetId });
                      } else if (ev.targetType === 'inbox') {
                        navigate('inbox', { inboxId: ev.targetId });
                      } else {
                        navigate('sources');
                      }
                    }}
                    className="shrink-0 font-mono text-[11px] text-[var(--craft-text-secondary)] hover:text-[var(--craft-accent)] cursor-pointer whitespace-nowrap"
                  >
                    Inspect
                  </button>
                </li>
              ))}
            </ol>
          )}
        </section>

        {/* Right 5 Columns: Agents at Work */}
        <section aria-label="Agents at Work" className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-mono text-[11px] font-semibold tracking-[0.14em] text-[var(--craft-text-muted)]">
              AGENTS AT WORK
            </h2>
            <button
              type="button"
              onClick={() => navigate('agents')}
              className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--craft-text-secondary)] hover:text-[var(--craft-accent)] cursor-pointer"
            >
              Govern agents
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>

          {activeWorkspace.agents.length === 0 ? (
            <EmptyState
              title="No agents connected."
              description="Connect an agent integration to assist with extraction, link discovery, and contradiction audits under human approval."
              actionLabel="Open Agents"
              onAction={() => navigate('agents')}
            />
          ) : (
            <div className="space-y-3">
              {/* Pending Human Approvals First */}
              {pendingApprovals.slice(0, 2).map((apv) => (
                <div
                  key={apv.id}
                  className="border border-[var(--craft-accent)]/60 bg-[var(--craft-surface-raised)] p-3.5"
                >
                  <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                    <span className="text-[var(--craft-accent)] font-semibold">
                      WAITING FOR REVIEW · {apv.agentName}
                    </span>
                    <span className="text-[var(--craft-text-muted)]">
                      {formatShortDate(apv.createdAt)}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs font-semibold text-[var(--craft-text)]">
                    {apv.title}
                  </p>
                  <p className="mt-1 text-xs text-[var(--craft-text-secondary)] leading-relaxed">
                    {apv.rationale}
                  </p>
                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleAgentApproval(apv.id, 'approved')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 bg-[var(--craft-accent)] text-[var(--craft-accent-ink)] text-xs font-semibold hover:opacity-90 cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAgentApproval(apv.id, 'rejected')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 border border-[var(--craft-border-strong)] text-xs text-[var(--craft-text-secondary)] hover:text-[var(--craft-text)] cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                      Reject
                    </button>
                  </div>
                </div>
              ))}

              {/* Registered Agent Status Roster */}
              <div className="border border-[var(--craft-border)] bg-[var(--craft-surface)] divide-y divide-[var(--craft-border)]">
                {activeWorkspace.agents.map((agent) => (
                  <div key={agent.id} className="p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--craft-text)]">
                        {agent.name}
                      </span>
                      <span
                        className={`font-mono text-[10px] ${
                          agent.status === 'working'
                            ? 'text-[var(--craft-lime)]'
                            : agent.status === 'waiting_for_review'
                              ? 'text-[var(--craft-accent)]'
                              : agent.status === 'failed'
                                ? 'text-[var(--craft-danger)]'
                                : 'text-[var(--craft-text-muted)]'
                        }`}
                      >
                        {agent.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[var(--craft-text-secondary)]">
                      {agent.currentOperation}
                    </p>
                    <p className="mt-1.5 font-mono text-[10px] text-[var(--craft-text-muted)]">
                      Scope: {agent.targetArea} · Reads {agent.readOpsTotal} · Writes {agent.writeOpsTotal}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* 5. Full-Width Knowledge Connections (Real Stored Relationships Preview) */}
      <section aria-label="Knowledge Connections" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-mono text-[11px] font-semibold tracking-[0.14em] text-[var(--craft-text-muted)]">
              KNOWLEDGE CONNECTIONS
            </h2>
            <p className="text-xs text-[var(--craft-text-secondary)] mt-0.5">
              Live neighborhood from stored workspace relationships — click any node to refocus or open the full Graph Explorer.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              navigate('graph', {
                graphFocusId: graphPreview?.anchorId ?? undefined,
              })
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[var(--craft-border-strong)] bg-[var(--craft-surface)] hover:bg-[var(--craft-surface-raised)] text-xs font-medium text-[var(--craft-text)] cursor-pointer whitespace-nowrap"
          >
            <Network className="h-3.5 w-3.5 text-[var(--craft-accent)]" />
            Open Graph Explorer
          </button>
        </div>

        {!graphPreview ? (
          <EmptyState
            title="Connections appear as knowledge grows."
            description="Compile sources from your Inbox or link concepts inside Knowledge pages to map your workspace graph."
            actionLabel="Open Graph Explorer"
            onAction={() => navigate('graph')}
          />
        ) : (
          <div className="border border-[var(--craft-border)] bg-[var(--craft-surface)] overflow-hidden">
            <div className="grid grid-cols-1 lg:grid-cols-12">
              <div className="lg:col-span-8 craft-grid-bg p-3 overflow-x-auto">
                <svg
                  viewBox="0 0 820 260"
                  className="w-full h-[230px] min-w-[540px]"
                  role="img"
                  aria-label="Interactive preview of stored knowledge relationships"
                >
                  {graphPreview.edges.map((edge) => {
                    const src = graphPreview.positioned.find((n) => n.id === edge.sourceId);
                    const tgt = graphPreview.positioned.find((n) => n.id === edge.targetId);
                    if (!src || !tgt) return null;
                    const mx = (src.x + tgt.x) / 2;
                    const my = (src.y + tgt.y) / 2;
                    const relText = edge.relation.replace(/_/g, ' ');
                    const pillW = Math.max(42, relText.length * 5.8 + 10);
                    return (
                      <g key={edge.id}>
                        <line
                          x1={src.x}
                          y1={src.y}
                          x2={tgt.x}
                          y2={tgt.y}
                          stroke={
                            edge.relation === 'contradicts'
                              ? 'var(--craft-danger)'
                              : 'var(--craft-border-strong)'
                          }
                          strokeWidth={edge.relation === 'contradicts' ? 1.8 : 1.2}
                          strokeDasharray={edge.relation === 'references' ? '4 3' : undefined}
                        />
                        <rect
                          x={mx - pillW / 2}
                          y={my - 13}
                          width={pillW}
                          height={14}
                          rx={2}
                          fill="var(--craft-surface)"
                          fillOpacity={0.94}
                        />
                        <text
                          x={mx}
                          y={my - 3}
                          textAnchor="middle"
                          fill="var(--craft-text-muted)"
                          fontSize="9"
                          fontFamily="var(--font-mono)"
                        >
                          {relText}
                        </text>
                      </g>
                    );
                  })}

                  {graphPreview.positioned.map((node) => {
                    const isAnchor = node.id === graphPreview.anchorId;
                    return (
                      <g
                        key={node.id}
                        transform={`translate(${node.x}, ${node.y})`}
                        onClick={() => setPreviewFocusId(node.id)}
                        className="cursor-pointer"
                      >
                        <rect
                          x={-74}
                          y={-18}
                          width={148}
                          height={36}
                          rx={2}
                          fill={isAnchor ? 'var(--craft-paper)' : 'var(--craft-surface-raised)'}
                          stroke={isAnchor ? 'var(--craft-accent)' : 'var(--craft-border-strong)'}
                          strokeWidth={isAnchor ? 2 : 1}
                        />
                        <text
                          x={0}
                          y={-2}
                          textAnchor="middle"
                          fill={isAnchor ? 'var(--craft-paper-text)' : 'var(--craft-text)'}
                          fontSize="10.5"
                          fontWeight={isAnchor ? '700' : '500'}
                          fontFamily="var(--font-sans)"
                        >
                          {node.label.length > 21 ? `${node.label.slice(0, 19)}...` : node.label}
                        </text>
                        <text
                          x={0}
                          y={11}
                          textAnchor="middle"
                          fill={isAnchor ? 'var(--craft-paper-muted)' : 'var(--craft-text-muted)'}
                          fontSize="8.5"
                          fontFamily="var(--font-mono)"
                        >
                          {node.kind} · {node.degree} link{node.degree === 1 ? '' : 's'}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-[var(--craft-border)] p-4 flex flex-col justify-between gap-3">
                <div>
                  <p className="font-mono text-[10px] tracking-[0.12em] text-[var(--craft-text-muted)]">
                    STORED EDGES IN VIEW ({graphPreview.edges.length})
                  </p>
                  <div className="mt-2.5 space-y-2 max-h-[168px] overflow-y-auto pr-1">
                    {graphPreview.edges.map((e) => {
                      const src = graphPreview.positioned.find((n) => n.id === e.sourceId);
                      const tgt = graphPreview.positioned.find((n) => n.id === e.targetId);
                      return (
                        <div key={e.id} className="text-xs border-b border-[var(--craft-border)] pb-2 last:border-b-0">
                          <p className="font-medium text-[var(--craft-text)]">
                            {src?.label ?? e.sourceId}{' '}
                            <span className="font-mono text-[10px] text-[var(--craft-accent)]">
                              [{e.relation.replace(/_/g, ' ')}]
                            </span>{' '}
                            {tgt?.label ?? e.targetId}
                          </p>
                          <p className="text-[11px] text-[var(--craft-text-muted)] mt-0.5">
                            {e.evidenceNote}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-[var(--craft-border)]">
                  <button
                    type="button"
                    onClick={() => {
                      const anchor = graphPreview.positioned.find(
                        (n) => n.id === graphPreview.anchorId
                      );
                      if (!anchor) return;
                      if (anchor.kind === 'project') {
                        openInspector({ kind: 'project', id: anchor.id });
                      } else if (anchor.kind === 'source') {
                        openInspector({ kind: 'source', id: anchor.id });
                      } else {
                        openInspector({ kind: 'knowledge', id: anchor.id });
                      }
                    }}
                    className="text-xs font-medium text-[var(--craft-accent)] hover:underline cursor-pointer"
                  >
                    Inspect selected node
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
