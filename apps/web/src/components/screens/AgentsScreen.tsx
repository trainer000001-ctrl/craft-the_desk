import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  Edit3,
  Layers,
  Play,
  Plus,
  Power,
  Shield,
  Terminal,
  Trash2,
  Webhook,
  X,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import type {
  AgentRun,
  CollectionHookRecord,
  HookActionType,
  HookTriggerEvent,
  MultiAgentPipelineResult,
} from '@craft/types';
import {
  AGENT_RUNS_MANIFEST,
  formatShortDate,
  getScreenManifest,
} from '@craft/manifest';
import { buildSideBySideDiffRows, computeLineDiff } from '@craft/core';
import {
  CollectionDataGrid,
  EmptyState,
  ManifestScreenHeader,
  MarkdownDiffViewer,
} from '@craft/ui';

export function AgentsScreen() {
  const {
    activeWorkspace,
    handleAgentApproval,
    triggerAgentRun,
    runMultiAgentPlaybook,
    connectDefaultAgent,
    craftFetch,
    pushToast,
    navigate,
    openInspector,
  } = useWorkspace();

  const [focusQuery, setFocusQuery] = useState('');
  const [playbookQuery, setPlaybookQuery] = useState('');
  const [playbookRunning, setPlaybookRunning] = useState(false);
  const [playbookResult, setPlaybookResult] = useState<MultiAgentPipelineResult | null>(null);

  // Event-Driven Collection Hooks (_hooks)
  const [hooks, setHooks] = useState<CollectionHookRecord[]>([]);
  const [hooksLoading, setHooksLoading] = useState(false);
  const [newHookName, setNewHookName] = useState('');
  const [newHookCollection, setNewHookCollection] = useState('inbox');
  const [newHookTrigger, setNewHookTrigger] = useState<HookTriggerEvent>('record.created');
  const [newHookAction, setNewHookAction] = useState<HookActionType>('run_multi_agent_pipeline');
  const [newHookPrompt, setNewHookPrompt] = useState(
    'Cross-reference incoming records against canonical knowledge and stage a diff.'
  );

  const [editingApprovalId, setEditingApprovalId] = useState<string | null>(null);
  const [editedSnapshots, setEditedSnapshots] = useState<Record<string, string>>({});
  const [expandedTraceIds, setExpandedTraceIds] = useState<Record<string, boolean>>({});

  const fetchHooks = useCallback(async () => {
    setHooksLoading(true);
    try {
      const res = await craftFetch(
        `/api/hooks?workspaceId=${encodeURIComponent(activeWorkspace.id)}`
      );
      const data = await res.json();
      if (res.ok && Array.isArray(data.hooks)) {
        setHooks(data.hooks);
      }
    } catch {
      // ignore offline
    } finally {
      setHooksLoading(false);
    }
  }, [craftFetch, activeWorkspace.id]);

  useEffect(() => {
    void fetchHooks();
  }, [fetchHooks]);

  const handleRunPlaybook = async (e: React.FormEvent) => {
    e.preventDefault();
    setPlaybookRunning(true);
    const result = await runMultiAgentPlaybook(
      playbookQuery.trim() || 'Audit workspace claims, surface contradictions, and synthesize improvements'
    );
    setPlaybookRunning(false);
    if (result) {
      setPlaybookResult(result);
    }
  };

  const handleCreateHook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHookName.trim()) return;
    try {
      const res = await craftFetch('/api/hooks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newHookName.trim(),
          collectionName: newHookCollection,
          triggerEvent: newHookTrigger,
          actionType: newHookAction,
          targetPrompt: newHookPrompt.trim(),
          enabled: true,
          workspaceId: activeWorkspace.id,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        pushToast(data.error || 'Could not create hook.', 'warn');
        return;
      }
      setNewHookName('');
      pushToast(`Created collection hook "${data.hook.name}".`, 'success');
      await fetchHooks();
    } catch {
      pushToast('Network error creating collection hook.', 'warn');
    }
  };

  const handleToggleHook = async (hook: CollectionHookRecord) => {
    try {
      const res = await craftFetch(`/api/hooks/${encodeURIComponent(hook.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: !hook.enabled }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        pushToast(data.error || 'Unable to update hook.', 'warn');
        return;
      }
      pushToast(
        `${hook.enabled ? 'Paused' : 'Enabled'} hook "${hook.name}".`,
        'neutral'
      );
      await fetchHooks();
    } catch {
      pushToast('Network error updating hook.', 'warn');
    }
  };

  const handleDeleteHook = async (hook: CollectionHookRecord) => {
    try {
      const res = await craftFetch(`/api/hooks/${encodeURIComponent(hook.id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        pushToast(data.error || 'Unable to delete hook.', 'warn');
        return;
      }
      pushToast(`Deleted hook "${hook.name}".`, 'neutral');
      await fetchHooks();
    } catch {
      pushToast('Network error deleting hook.', 'warn');
    }
  };

  const pendingApprovals = activeWorkspace.agentApprovals.filter(
    (a) => a.status === 'pending'
  );
  const resolvedApprovals = activeWorkspace.agentApprovals.filter(
    (a) => a.status !== 'pending'
  );

  const screen = getScreenManifest('agents');

  const toggleTrace = (id: string) => {
    setExpandedTraceIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="space-y-6 pb-8">
      <ManifestScreenHeader screen={screen} />

      {activeWorkspace.agents.length === 0 ? (
        <EmptyState
          title="No agents connected."
          description="Connect an available workspace agent with explicit human-gated write permissions to assist with extraction and synthesis."
          actionLabel="Connect Atlas Archivist"
          onAction={connectDefaultAgent}
        />
      ) : (
        <>
          {/* Multi-Agent Playbook Pipeline (Researcher -> Critic -> Synthesizer) */}
          <section
            aria-label="Multi-Agent Playbook Pipeline"
            className="border border-[var(--craft-border-strong)] bg-[var(--craft-surface)] p-4 md:p-5 space-y-4"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-[var(--craft-accent)]" aria-hidden="true" />
                <h2 className="font-mono text-[11px] font-semibold tracking-[0.14em] text-[var(--craft-accent)]">
                  MULTI-AGENT PLAYBOOK (RESEARCHER → CRITIC → SYNTHESIZER)
                </h2>
              </div>
              <span className="font-mono text-[10px] text-[var(--craft-text-muted)]">
                3-stage human-gated pipeline · stages diff approval automatically
              </span>
            </div>

            <form onSubmit={handleRunPlaybook} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={playbookQuery}
                onChange={(e) => setPlaybookQuery(e.target.value)}
                placeholder="Focus topic (e.g. 'Audit memory consolidation claims and surface contradictions')..."
                aria-label="Multi-agent playbook focus query"
                className="flex-1 border border-[var(--craft-border)] bg-[var(--craft-bg)] px-3 py-2 text-xs text-[var(--craft-text)] placeholder:text-[var(--craft-text-muted)]"
              />
              <button
                type="submit"
                disabled={playbookRunning}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[var(--craft-accent)] text-[var(--craft-accent-ink)] text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <Play className="h-3.5 w-3.5" />
                {playbookRunning ? 'Running 3-Stage Pipeline...' : 'Run Playbook'}
              </button>
            </form>

            {playbookResult && (
              <div className="space-y-3 border-t border-[var(--craft-border)] pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-mono text-[11px] text-[var(--craft-lime)]">
                    Target: {playbookResult.targetKnowledgeTitle} · {playbookResult.diffSummary}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      navigate('knowledge_detail', {
                        knowledgeId: playbookResult.targetKnowledgeId,
                      })
                    }
                    className="font-mono text-[11px] text-[var(--craft-accent)] hover:underline cursor-pointer"
                  >
                    Open target page
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {playbookResult.stages.map((stage, idx) => (
                    <div
                      key={`${stage.stage}-${idx}`}
                      className="border border-[var(--craft-border)] bg-[var(--craft-bg)] p-3 space-y-1.5"
                    >
                      <div className="flex items-center justify-between font-mono text-[10px]">
                        <span className="uppercase text-[var(--craft-accent)] font-semibold">
                          0{idx + 1}. {stage.stage}
                        </span>
                        <span className="text-[var(--craft-text-muted)]">{stage.durationMs}ms</span>
                      </div>
                      <p className="text-xs font-medium text-[var(--craft-text)]">{stage.agentName}</p>
                      <p className="text-[11px] text-[var(--craft-text-secondary)] leading-relaxed">
                        {stage.summary}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Pending Human Approvals Queue with Markdown Diff Review */}
          <section aria-label="Pending Agent Approvals" className="space-y-3">
            <h2 className="font-mono text-[11px] font-semibold tracking-[0.14em] text-[var(--craft-accent)]">
              PENDING HUMAN APPROVALS ({pendingApprovals.length})
            </h2>

            {pendingApprovals.length === 0 ? (
              <div className="border border-[var(--craft-border)] bg-[var(--craft-surface)] px-4 py-5 text-xs text-[var(--craft-text-secondary)]">
                No agent writes awaiting review. Trigger a grounded multi-step agent analysis below to stage a Markdown diff proposal.
              </div>
            ) : (
              <div className="space-y-4">
                {pendingApprovals.map((apv) => {
                  const targetPage = activeWorkspace.knowledge.find(
                    (k) => k.id === apv.targetKnowledgeId
                  );
                  const beforeText = apv.beforeSnapshot ?? targetPage?.content ?? '';
                  const baseAfterText =
                    apv.afterSnapshot ??
                    (beforeText
                      ? `${beforeText}\n\n### Agent Synthesis (${apv.agentName})\n${apv.proposedContent}`
                      : apv.proposedContent);
                  const activeAfterText = editedSnapshots[apv.id] ?? baseAfterText;
                  const diff = computeLineDiff(beforeText, activeAfterText);
                  const sideBySideRows = buildSideBySideDiffRows(diff.lines);
                  const isEditingThis = editingApprovalId === apv.id;
                  const traceSteps = apv.toolTrace ?? [];
                  const citedIds = apv.citedSourceIds ?? [];
                  const traceOpen = Boolean(expandedTraceIds[apv.id]);

                  return (
                    <article
                      key={apv.id}
                      className="border border-[var(--craft-accent)]/70 bg-[var(--craft-surface-raised)] p-4 md:p-5 space-y-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                        <span className="text-[var(--craft-accent)] font-semibold">
                          {apv.agentName} · {apv.actionType.replace(/_/g, ' ')}
                        </span>
                        <span className="text-[var(--craft-text-muted)]">
                          Staged {formatShortDate(apv.createdAt)} · {apv.diffSummary || diff.summary}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h3 className="font-display text-lg font-bold text-[var(--craft-text)]">
                            {apv.title}
                          </h3>
                          {targetPage && (
                            <button
                              type="button"
                              onClick={() =>
                                navigate('knowledge_detail', { knowledgeId: targetPage.id })
                              }
                              className="mt-0.5 font-mono text-[11px] text-[var(--craft-text-secondary)] hover:text-[var(--craft-accent)] cursor-pointer"
                            >
                              Target page: {targetPage.title}
                            </button>
                          )}
                        </div>

                        {apv.actionType === 'append_knowledge' && (
                          <button
                            type="button"
                            onClick={() => {
                              if (isEditingThis) {
                                setEditingApprovalId(null);
                              } else {
                                setEditedSnapshots((prev) => ({
                                  ...prev,
                                  [apv.id]: activeAfterText,
                                }));
                                setEditingApprovalId(apv.id);
                              }
                            }}
                            className="inline-flex items-center gap-1.5 border border-[var(--craft-border-strong)] bg-[var(--craft-surface)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--craft-text-secondary)] hover:text-[var(--craft-accent)] hover:border-[var(--craft-accent)] cursor-pointer"
                          >
                            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                            {isEditingThis ? 'Done Editing' : 'Edit Before Commit'}
                          </button>
                        )}
                      </div>

                      {/* Side-by-Side / Unified Markdown Diff Review */}
                      <MarkdownDiffViewer
                        lines={diff.lines}
                        sideBySideRows={sideBySideRows}
                        additions={diff.additions}
                        deletions={diff.deletions}
                        beforeLabel={`Current · ${targetPage?.title ?? 'Canonical'}`}
                        afterLabel={
                          editedSnapshots[apv.id] !== undefined
                            ? 'Human-Edited Revision'
                            : `Proposed by ${apv.agentName}`
                        }
                      />

                      {isEditingThis && (
                        <div className="space-y-1.5">
                          <label className="block font-mono text-[10px] tracking-[0.12em] text-[var(--craft-accent)]">
                            EDIT PROPOSED MARKDOWN BEFORE COMMIT (DIFF UPDATES LIVE)
                          </label>
                          <textarea
                            rows={8}
                            value={activeAfterText}
                            onChange={(e) =>
                              setEditedSnapshots((prev) => ({
                                ...prev,
                                [apv.id]: e.target.value,
                              }))
                            }
                            aria-label="Edit proposed Markdown revision before committing"
                            className="w-full border border-[var(--craft-accent)] bg-[var(--craft-bg)] p-3 font-mono text-xs leading-relaxed text-[var(--craft-text)]"
                          />
                        </div>
                      )}

                      {/* Rationale + Cited Sources + Collapsible Agent Tool Trace */}
                      <div className="border border-[var(--craft-border)] bg-[var(--craft-bg)] p-3.5 text-xs space-y-2.5">
                        <p className="text-[var(--craft-text-secondary)] leading-relaxed">
                          <span className="font-mono text-[10px] text-[var(--craft-text-muted)] mr-1.5">
                            RATIONALE:
                          </span>
                          {apv.rationale}
                        </p>

                        {citedIds.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            <span className="font-mono text-[10px] text-[var(--craft-text-muted)]">
                              CITED CONTEXT:
                            </span>
                            {citedIds.map((cid) => {
                              const k = activeWorkspace.knowledge.find((item) => item.id === cid);
                              const s = activeWorkspace.sources.find((item) => item.id === cid);
                              const label = k?.title ?? s?.title ?? cid;
                              return (
                                <button
                                  key={cid}
                                  type="button"
                                  onClick={() => {
                                    if (k) navigate('knowledge_detail', { knowledgeId: k.id });
                                    else if (s) openInspector({ kind: 'source', id: s.id });
                                  }}
                                  className="border border-[var(--craft-border)] bg-[var(--craft-surface)] px-2 py-0.5 font-mono text-[10px] text-[var(--craft-accent)] hover:border-[var(--craft-accent)] cursor-pointer"
                                >
                                  {label}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {traceSteps.length > 0 && (
                          <div className="border-t border-[var(--craft-border)] pt-2">
                            <button
                              type="button"
                              onClick={() => toggleTrace(apv.id)}
                              className="inline-flex items-center gap-1.5 font-mono text-[10px] text-[var(--craft-text-secondary)] hover:text-[var(--craft-text)] cursor-pointer"
                            >
                              {traceOpen ? (
                                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                              <Terminal className="h-3 w-3 text-[var(--craft-lime)]" aria-hidden="true" />
                              AGENT TOOL TRACE ({traceSteps.length} step{traceSteps.length === 1 ? '' : 's'})
                            </button>
                            {traceOpen && (
                              <ol className="mt-2 space-y-1.5 pl-2 border-l border-[var(--craft-border-strong)] font-mono text-[11px]">
                                {traceSteps.map((step, idx) => (
                                  <li key={`${apv.id}-tr-${idx}`} className="pl-2">
                                    <span className="text-[var(--craft-lime)] font-semibold">
                                      {idx + 1}. {step.tool}
                                    </span>
                                    <p className="text-[var(--craft-text-secondary)] text-[10px]">
                                      -&gt; {step.summary}
                                    </p>
                                  </li>
                                ))}
                              </ol>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            const override =
                              editedSnapshots[apv.id] !== undefined
                                ? editedSnapshots[apv.id]
                                : undefined;
                            setEditingApprovalId(null);
                            handleAgentApproval(apv.id, 'approved', override);
                          }}
                          className="inline-flex items-center gap-1.5 px-4 py-2 bg-[var(--craft-accent)] text-[var(--craft-accent-ink)] text-xs font-semibold hover:opacity-90 cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Approve & Commit Diff
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingApprovalId(null);
                            handleAgentApproval(apv.id, 'rejected');
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[var(--craft-border-strong)] text-xs text-[var(--craft-text-secondary)] hover:text-[var(--craft-text)] cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                          Reject
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Registered Agents & Grounded Run Focus */}
          <section aria-label="Registered Agents" className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h2 className="font-mono text-[11px] font-semibold tracking-[0.14em] text-[var(--craft-text-muted)]">
                REGISTERED AGENTS ({activeWorkspace.agents.length})
              </h2>
              <input
                type="text"
                value={focusQuery}
                onChange={(e) => setFocusQuery(e.target.value)}
                placeholder="Optional research focus for next agent run (Hybrid BM25 + Graph)..."
                aria-label="Optional research focus query for agent run"
                className="w-full sm:w-96 border border-[var(--craft-border)] bg-[var(--craft-surface)] px-3 py-1.5 text-xs text-[var(--craft-text)] placeholder:text-[var(--craft-text-muted)]"
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {activeWorkspace.agents.map((agent) => (
                <article
                  key={agent.id}
                  className="border border-[var(--craft-border)] bg-[var(--craft-surface)] p-4 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-base font-bold text-[var(--craft-text)]">
                        {agent.name}
                      </h3>
                      <span
                        className={`font-mono text-[10px] uppercase ${
                          agent.status === 'working'
                            ? 'text-[var(--craft-lime)] font-semibold'
                            : agent.status === 'waiting_for_review'
                              ? 'text-[var(--craft-accent)] font-semibold'
                              : agent.status === 'failed'
                                ? 'text-[var(--craft-danger)] font-semibold'
                                : 'text-[var(--craft-text-muted)]'
                        }`}
                      >
                        {agent.status.replace(/_/g, ' ')}
                      </span>
                    </div>

                    <p className="text-xs leading-relaxed text-[var(--craft-text-secondary)]">
                      {agent.role}
                    </p>

                    <div className="border-t border-[var(--craft-border)] pt-2.5 space-y-1 font-mono text-[10px] text-[var(--craft-text-muted)]">
                      <p className="text-[var(--craft-text)]">
                        Op: {agent.currentOperation}
                      </p>
                      <p>Read ops: {agent.readOpsTotal} · Write ops: {agent.writeOpsTotal}</p>
                      <p>Context: {agent.contextUsageLabel}</p>
                      <p className="flex items-center gap-1 text-[var(--craft-lime)] pt-1">
                        <Shield className="h-3 w-3 shrink-0" />
                        {agent.permissions.requiresHumanApproval
                          ? 'Human approval gate enforced'
                          : 'Direct write enabled'}
                      </p>
                      <p>Read: {agent.permissions.readScopes.join(', ')}</p>
                      <p>Write: {agent.permissions.writeScopes.join(', ')}</p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={agent.status === 'working'}
                    onClick={() => void triggerAgentRun(agent.id, focusQuery)}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 border border-[var(--craft-border-strong)] bg-[var(--craft-surface-raised)] hover:border-[var(--craft-accent)] text-xs font-semibold text-[var(--craft-text)] disabled:opacity-50 cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5 text-[var(--craft-accent)]" />
                    {agent.status === 'working' ? 'Running hybrid analysis...' : 'Run Grounded Analysis'}
                  </button>
                </article>
              ))}
            </div>
          </section>

          {/* Event-Driven Collection Hooks (_hooks) */}
          <section
            aria-label="Event-Driven Collection Hooks"
            className="border border-[var(--craft-border)] bg-[var(--craft-surface)] p-4 md:p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--craft-border)] pb-3">
              <div className="flex items-center gap-2">
                <Webhook className="h-4 w-4 text-[var(--craft-lime)]" aria-hidden="true" />
                <h2 className="font-mono text-[11px] font-semibold tracking-[0.14em] text-[var(--craft-text)]">
                  EVENT-DRIVEN COLLECTION HOOKS (_hooks · {hooks.length})
                </h2>
              </div>
              <span className="font-mono text-[10px] text-[var(--craft-text-muted)]">
                Auto-fires playbooks or health audits when MikroORM records change
              </span>
            </div>

            {hooksLoading ? (
              <p className="text-xs text-[var(--craft-text-muted)]">Loading hooks...</p>
            ) : hooks.length === 0 ? (
              <p className="text-xs text-[var(--craft-text-muted)]">No collection hooks registered yet.</p>
            ) : (
              <div className="divide-y divide-[var(--craft-border)] border border-[var(--craft-border)] bg-[var(--craft-bg)]">
                {hooks.map((hook) => (
                  <div
                    key={hook.id}
                    className="px-3.5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-[var(--craft-text)]">{hook.name}</span>
                        <span className="font-mono text-[10px] px-1.5 py-0.5 border border-[var(--craft-border)] text-[var(--craft-accent)]">
                          {hook.collectionName}:{hook.triggerEvent}
                        </span>
                        <span className="font-mono text-[10px] text-[var(--craft-lime)]">
                          → {hook.actionType.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--craft-text-secondary)] truncate">
                        {hook.targetPrompt}
                      </p>
                      <p className="font-mono text-[10px] text-[var(--craft-text-muted)]">
                        Triggered {hook.runCount}×
                        {hook.lastTriggeredAt ? ` · Last ${formatShortDate(hook.lastTriggeredAt)}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleToggleHook(hook)}
                        aria-label={`${hook.enabled ? 'Pause' : 'Enable'} hook ${hook.name}`}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 border font-mono text-[10px] cursor-pointer ${
                          hook.enabled
                            ? 'border-[var(--craft-lime)] text-[var(--craft-lime)]'
                            : 'border-[var(--craft-border)] text-[var(--craft-text-muted)]'
                        }`}
                      >
                        <Power className="h-3 w-3" />
                        {hook.enabled ? 'ACTIVE' : 'PAUSED'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteHook(hook)}
                        aria-label={`Delete hook ${hook.name}`}
                        className="p-1.5 border border-[var(--craft-border)] text-[var(--craft-text-muted)] hover:text-[var(--craft-danger)] hover:border-[var(--craft-danger)] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleCreateHook} className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end pt-1">
              <div className="md:col-span-3">
                <label className="block font-mono text-[10px] text-[var(--craft-text-muted)] mb-1">
                  HOOK NAME
                </label>
                <input
                  type="text"
                  value={newHookName}
                  onChange={(e) => setNewHookName(e.target.value)}
                  placeholder="e.g. Auto-Audit New Sources"
                  aria-label="New collection hook name"
                  className="w-full border border-[var(--craft-border)] bg-[var(--craft-bg)] px-2.5 py-1.5 text-xs text-[var(--craft-text)]"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block font-mono text-[10px] text-[var(--craft-text-muted)] mb-1">
                  COLLECTION
                </label>
                <select
                  value={newHookCollection}
                  onChange={(e) => setNewHookCollection(e.target.value)}
                  aria-label="Target collection for hook"
                  className="w-full border border-[var(--craft-border)] bg-[var(--craft-bg)] px-2 py-1.5 font-mono text-xs text-[var(--craft-text)]"
                >
                  <option value="inbox">inbox</option>
                  <option value="sources">sources</option>
                  <option value="knowledge">knowledge</option>
                  <option value="projects">projects</option>
                </select>
              </div>
              <div className="md:col-span-2">
                <label className="block font-mono text-[10px] text-[var(--craft-text-muted)] mb-1">
                  EVENT
                </label>
                <select
                  value={newHookTrigger}
                  onChange={(e) => setNewHookTrigger(e.target.value as HookTriggerEvent)}
                  aria-label="Hook trigger event"
                  className="w-full border border-[var(--craft-border)] bg-[var(--craft-bg)] px-2 py-1.5 font-mono text-xs text-[var(--craft-text)]"
                >
                  <option value="record.created">record.created</option>
                  <option value="record.updated">record.updated</option>
                </select>
              </div>
              <div className="md:col-span-3">
                <label className="block font-mono text-[10px] text-[var(--craft-text-muted)] mb-1">
                  ACTION
                </label>
                <select
                  value={newHookAction}
                  onChange={(e) => setNewHookAction(e.target.value as HookActionType)}
                  aria-label="Hook action type"
                  className="w-full border border-[var(--craft-border)] bg-[var(--craft-bg)] px-2 py-1.5 font-mono text-xs text-[var(--craft-text)]"
                >
                  <option value="run_multi_agent_pipeline">Run 3-Stage Playbook</option>
                  <option value="flag_health_audit">Run Epistemic Health Audit</option>
                </select>
              </div>
              <div className="md:col-span-2">
                <button
                  type="submit"
                  disabled={!newHookName.trim()}
                  className="w-full inline-flex items-center justify-center gap-1 px-3 py-1.5 bg-[var(--craft-surface-raised)] border border-[var(--craft-border-strong)] hover:border-[var(--craft-accent)] text-xs font-semibold text-[var(--craft-text)] disabled:opacity-40 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Hook
                </button>
              </div>
            </form>
          </section>

          {/* Recent Runs & Error Trace (Manifest-Driven Data Grid) */}
          <section aria-label="Agent Execution Log" className="space-y-3">
            <h2 className="font-mono text-[11px] font-semibold tracking-[0.14em] text-[var(--craft-text-muted)]">
              RECENT RUNS & TRACEABILITY ({activeWorkspace.agentRuns.length})
            </h2>

            <CollectionDataGrid<AgentRun>
              manifest={AGENT_RUNS_MANIFEST}
              records={activeWorkspace.agentRuns}
              renderCell={(field, run) => {
                if (field.name === 'agentId') {
                  const ag = activeWorkspace.agents.find((a) => a.id === run.agentId);
                  return (
                    <span className="font-medium text-[var(--craft-text)] whitespace-nowrap">
                      {ag?.name ?? run.agentId}
                    </span>
                  );
                }
                if (field.name === 'operation') {
                  return (
                    <div className="min-w-0">
                      <p className="font-medium text-[var(--craft-text)] truncate">{run.operation}</p>
                      <p className="text-[11px] text-[var(--craft-text-muted)] truncate">
                        {run.resultSummary}
                      </p>
                      {run.errorDetail && (
                        <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-[var(--craft-danger)]">
                          <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                          {run.errorDetail}
                        </p>
                      )}
                    </div>
                  );
                }
                return undefined;
              }}
            />
          </section>

          {resolvedApprovals.length > 0 && (
            <section className="space-y-2">
              <h2 className="font-mono text-[11px] font-semibold tracking-[0.14em] text-[var(--craft-text-muted)]">
                REVIEWED PROPOSALS ({resolvedApprovals.length})
              </h2>
              <div className="border border-[var(--craft-border)] bg-[var(--craft-surface)] divide-y divide-[var(--craft-border)]">
                {resolvedApprovals.map((apv) => (
                  <div key={apv.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                    <span className="text-[var(--craft-text-secondary)]">
                      <strong className="text-[var(--craft-text)]">{apv.title}</strong> ({apv.agentName})
                    </span>
                    <span
                      className={`font-mono text-[10px] uppercase ${
                        apv.status === 'approved' ? 'text-[var(--craft-lime)]' : 'text-[var(--craft-text-muted)]'
                      }`}
                    >
                      {apv.status}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
