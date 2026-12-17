import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckSquare,
  Network,
  Plus,
  Square,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import {
  PROJECTS_MANIFEST,
  formatShortDate,
  getScreenManifest,
} from '@craft/manifest';
import {
  EmptyState,
  ManifestForm,
  ManifestScreenHeader,
  Modal,
} from '@craft/ui';

export function ProjectsScreen() {
  const {
    activeWorkspace,
    activeProjectId,
    setActiveProjectId,
    navigate,
    openInspector,
    createProject,
    toggleTask,
    addTask,
    recordDecision,
  } = useWorkspace();

  const screen = getScreenManifest('projects');
  const [createOpen, setCreateOpen] = useState(false);

  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskAssignee, setNewTaskAssignee] = useState('You');

  const [decisionOpen, setDecisionOpen] = useState(false);
  const [decTitle, setDecTitle] = useState('');
  const [decRationale, setDecRationale] = useState('');
  const [decStatus, setDecStatus] = useState<'accepted' | 'proposed' | 'superseded'>('accepted');

  const project = useMemo(() => {
    return (
      activeWorkspace.projects.find((p) => p.id === activeProjectId) ??
      activeWorkspace.projects[0] ??
      null
    );
  }, [activeWorkspace.projects, activeProjectId]);

  const projectActivity = useMemo(() => {
    if (!project) return [];
    return activeWorkspace.activity
      .filter((a) => a.targetId === project.id || project.knowledgeIds.includes(a.targetId))
      .slice(0, 5);
  }, [activeWorkspace.activity, project]);

  const handleCreateProject = (data: Record<string, any>) => {
    const goalsList = Array.isArray(data.goals) ? data.goals : [];
    createProject({
      name: String(data.name ?? ''),
      code: String(data.code ?? ''),
      description: String(data.description ?? data.name ?? ''),
      goal: String(goalsList[0] ?? ''),
    });
    setCreateOpen(false);
  };

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!project || !newTaskTitle.trim()) return;
    addTask(project.id, newTaskTitle, newTaskAssignee);
    setNewTaskTitle('');
  };

  const handleAddDecision = (e: React.FormEvent) => {
    e.preventDefault();
    if (!project || !decTitle.trim()) return;
    recordDecision(project.id, {
      title: decTitle.trim(),
      rationale: decRationale.trim() || 'Recorded in project context.',
      status: decStatus,
    });
    setDecTitle('');
    setDecRationale('');
    setDecisionOpen(false);
  };

  return (
    <div className="space-y-5 pb-8">
      <ManifestScreenHeader
        screen={screen}
        actions={
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[var(--craft-accent)] text-[var(--craft-accent-ink)] text-xs font-semibold hover:opacity-90 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            New Project Context
          </button>
        }
      />

      {!project ? (
        <EmptyState
          title="Nothing in focus yet."
          description="Connect an existing project or create a workspace context to organize goals, architecture notes, decisions, risks, and integrated tasks."
          actionLabel="Create First Project"
          onAction={() => setCreateOpen(true)}
        />
      ) : (
        <>
          {/* Project Switcher Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {activeWorkspace.projects.map((p) => {
              const active = p.id === project.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setActiveProjectId(p.id)}
                  className={`px-3.5 py-2 border text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-[var(--craft-accent)] bg-[var(--craft-surface-raised)] text-[var(--craft-text)]'
                      : 'border-[var(--craft-border)] bg-[var(--craft-surface)] text-[var(--craft-text-secondary)] hover:text-[var(--craft-text)]'
                  }`}
                >
                  <span className="font-mono text-[10px] text-[var(--craft-accent)] mr-2">
                    {p.code}
                  </span>
                  {p.name}
                </button>
              );
            })}
          </div>

          {/* Editorial Project Header Band */}
          <section className="border border-[var(--craft-border-strong)] bg-[var(--craft-surface)] p-5 md:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-3xl">
                <p className="font-mono text-[11px] text-[var(--craft-text-muted)]">
                  {project.code} · {project.status.toUpperCase()} · Last activity {formatShortDate(project.lastActivityAt)}
                </p>
                <h2 className="mt-1 font-display text-2xl md:text-3xl font-bold text-[var(--craft-text)]">
                  {project.name}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[var(--craft-text-secondary)]">
                  {project.description}
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('graph', { graphFocusId: project.id })}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[var(--craft-border-strong)] bg-[var(--craft-surface-raised)] text-xs font-medium text-[var(--craft-text)] hover:border-[var(--craft-accent)] cursor-pointer whitespace-nowrap"
              >
                <Network className="h-3.5 w-3.5 text-[var(--craft-accent)]" />
                Project Graph
              </button>
            </div>

            <div className="mt-5 pt-4 border-t border-[var(--craft-border)] grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <h3 className="font-mono text-[10px] font-semibold tracking-[0.12em] text-[var(--craft-text-muted)]">
                  CURRENT STATE
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--craft-text)]">
                  {project.currentState}
                </p>
              </div>
              <div>
                <h3 className="font-mono text-[10px] font-semibold tracking-[0.12em] text-[var(--craft-text-muted)]">
                  ARCHITECTURE CONTEXT
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--craft-text-secondary)]">
                  {project.architectureContext}
                </p>
              </div>
            </div>
          </section>

          {/* Asymmetric 8 / 4 Context Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left 8 Columns: Goals, Decisions, Integrated Tasks */}
            <div className="lg:col-span-8 space-y-5">
              {/* Goals */}
              <section className="border border-[var(--craft-border)] bg-[var(--craft-surface)] p-4">
                <h3 className="font-mono text-[10px] font-semibold tracking-[0.12em] text-[var(--craft-text-muted)] mb-2.5">
                  GOALS ({project.goals.length})
                </h3>
                <ul className="space-y-1.5 text-sm text-[var(--craft-text)] list-disc pl-4">
                  {project.goals.map((g, i) => (
                    <li key={i} className="leading-relaxed">
                      {g}
                    </li>
                  ))}
                </ul>
              </section>

              {/* Integrated CRAFT Tasks */}
              <section className="border border-[var(--craft-border)] bg-[var(--craft-surface)] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-mono text-[10px] font-semibold tracking-[0.12em] text-[var(--craft-text-muted)]">
                    INTEGRATED TASKS ({project.tasks.filter((t) => t.status === 'done').length}/{project.tasks.length} DONE)
                  </h3>
                </div>

                {project.tasks.length === 0 ? (
                  <p className="text-xs text-[var(--craft-text-muted)]">No tasks tracked for this project yet.</p>
                ) : (
                  <ul className="divide-y divide-[var(--craft-border)]">
                    {project.tasks.map((task) => {
                      const done = task.status === 'done';
                      return (
                        <li key={task.id} className="py-2.5 flex items-center justify-between gap-3">
                          <button
                            type="button"
                            onClick={() => toggleTask(project.id, task.id)}
                            className="flex items-start gap-2.5 text-left cursor-pointer min-w-0 flex-1"
                          >
                            {done ? (
                              <CheckSquare className="h-4 w-4 text-[var(--craft-lime)] shrink-0 mt-0.5" />
                            ) : (
                              <Square className="h-4 w-4 text-[var(--craft-text-muted)] shrink-0 mt-0.5" />
                            )}
                            <span
                              className={`text-xs leading-snug ${
                                done
                                  ? 'line-through text-[var(--craft-text-muted)]'
                                  : 'text-[var(--craft-text)] font-medium'
                              }`}
                            >
                              {task.title}
                            </span>
                          </button>
                          <span className="font-mono text-[10px] text-[var(--craft-text-muted)] shrink-0">
                            {task.assignee}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}

                <form onSubmit={handleAddTask} className="pt-2 border-t border-[var(--craft-border)] flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={newTaskTitle}
                    onChange={(e) => setNewTaskTitle(e.target.value)}
                    placeholder="Add task to project..."
                    aria-label="Add project task"
                    className="flex-1 border border-[var(--craft-border)] bg-[var(--craft-bg)] px-3 py-1.5 text-xs text-[var(--craft-text)]"
                  />
                  <input
                    type="text"
                    value={newTaskAssignee}
                    onChange={(e) => setNewTaskAssignee(e.target.value)}
                    placeholder="Assignee"
                    aria-label="Task assignee"
                    className="sm:w-32 border border-[var(--craft-border)] bg-[var(--craft-bg)] px-3 py-1.5 text-xs text-[var(--craft-text)]"
                  />
                  <button
                    type="submit"
                    className="px-3.5 py-1.5 bg-[var(--craft-surface-raised)] border border-[var(--craft-border-strong)] hover:border-[var(--craft-accent)] text-xs font-medium text-[var(--craft-text)] cursor-pointer whitespace-nowrap"
                  >
                    Add Task
                  </button>
                </form>
              </section>

              {/* Important Decisions */}
              <section className="border border-[var(--craft-border)] bg-[var(--craft-surface)] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-mono text-[10px] font-semibold tracking-[0.12em] text-[var(--craft-text-muted)]">
                    IMPORTANT DECISIONS ({project.decisions.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => setDecisionOpen(true)}
                    className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--craft-accent)] hover:underline cursor-pointer"
                  >
                    <Plus className="h-3 w-3" />
                    Record decision
                  </button>
                </div>

                {project.decisions.length === 0 ? (
                  <p className="text-xs text-[var(--craft-text-muted)]">No formal decisions logged yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {project.decisions.map((dec) => (
                      <div key={dec.id} className="border border-[var(--craft-border)] bg-[var(--craft-bg)] p-3.5">
                        <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                          <span
                            className={
                              dec.status === 'accepted'
                                ? 'text-[var(--craft-lime)] font-semibold'
                                : 'text-[var(--craft-accent)] font-semibold'
                            }
                          >
                            {dec.status.toUpperCase()}
                          </span>
                          <span className="text-[var(--craft-text-muted)]">{dec.date}</span>
                        </div>
                        <p className="mt-1 text-sm font-semibold text-[var(--craft-text)]">{dec.title}</p>
                        <p className="mt-1 text-xs text-[var(--craft-text-secondary)] leading-relaxed">
                          {dec.rationale}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>

            {/* Right 4 Columns: Related Knowledge, Sources, Dependencies, Risks, Agent Context */}
            <aside className="lg:col-span-4 space-y-4">
              <div className="border border-[var(--craft-border)] bg-[var(--craft-surface)] p-4 space-y-2.5">
                <h3 className="font-mono text-[10px] font-semibold tracking-[0.12em] text-[var(--craft-text-muted)]">
                  RELATED KNOWLEDGE ({project.knowledgeIds.length})
                </h3>
                {project.knowledgeIds.length === 0 ? (
                  <p className="text-xs text-[var(--craft-text-muted)]">No linked pages yet.</p>
                ) : (
                  <ul className="space-y-1.5 text-xs">
                    {project.knowledgeIds.map((kid) => {
                      const k = activeWorkspace.knowledge.find((item) => item.id === kid);
                      if (!k) return null;
                      return (
                        <li key={kid}>
                          <button
                            type="button"
                            onClick={() => navigate('knowledge_detail', { knowledgeId: kid })}
                            className="text-left font-medium text-[var(--craft-text)] hover:text-[var(--craft-accent)] cursor-pointer"
                          >
                            {k.title}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <div className="border border-[var(--craft-border)] bg-[var(--craft-surface)] p-4 space-y-2.5">
                <h3 className="font-mono text-[10px] font-semibold tracking-[0.12em] text-[var(--craft-text-muted)]">
                  LINKED SOURCES ({project.sourceIds.length})
                </h3>
                {project.sourceIds.length === 0 ? (
                  <p className="text-xs text-[var(--craft-text-muted)]">No sources linked yet.</p>
                ) : (
                  <ul className="space-y-1.5 text-xs">
                    {project.sourceIds.map((sid) => {
                      const s = activeWorkspace.sources.find((item) => item.id === sid);
                      if (!s) return null;
                      return (
                        <li key={sid}>
                          <button
                            type="button"
                            onClick={() => openInspector({ kind: 'source', id: sid })}
                            className="text-left text-[var(--craft-text-secondary)] hover:text-[var(--craft-accent)] cursor-pointer"
                          >
                            {s.title}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <div className="border border-[var(--craft-border)] bg-[var(--craft-surface)] p-4 space-y-2">
                <h3 className="font-mono text-[10px] font-semibold tracking-[0.12em] text-[var(--craft-text-muted)]">
                  DEPENDENCIES & RISKS
                </h3>
                {project.dependencies.length > 0 && (
                  <p className="text-xs text-[var(--craft-text-secondary)]">
                    Depends on: {project.dependencies.join(' · ')}
                  </p>
                )}
                {project.risks.map((risk) => (
                  <div key={risk.id} className="mt-2 border border-[var(--craft-border)] bg-[var(--craft-bg)] p-2.5 text-xs">
                    <div className="flex items-center gap-1.5 font-medium text-[var(--craft-warn)]">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      {risk.title} ({risk.severity})
                    </div>
                    <p className="mt-1 text-[11px] text-[var(--craft-text-secondary)]">
                      Mitigation: {risk.mitigation}
                    </p>
                  </div>
                ))}
              </div>

              <div className="border border-[var(--craft-border)] bg-[var(--craft-surface)] p-4 space-y-1.5">
                <h3 className="font-mono text-[10px] font-semibold tracking-[0.12em] text-[var(--craft-text-muted)]">
                  AGENT CONTEXT
                </h3>
                <p className="text-xs leading-relaxed text-[var(--craft-text-secondary)]">
                  {project.agentContextNote}
                </p>
              </div>

              {projectActivity.length > 0 && (
                <div className="border border-[var(--craft-border)] bg-[var(--craft-surface)] p-4 space-y-2">
                  <h3 className="font-mono text-[10px] font-semibold tracking-[0.12em] text-[var(--craft-text-muted)]">
                    RECENT PROJECT ACTIVITY
                  </h3>
                  <ul className="space-y-1.5 text-xs">
                    {projectActivity.map((ev) => (
                      <li key={ev.id} className="text-[var(--craft-text-secondary)]">
                        <span className="text-[var(--craft-text)] font-medium">{ev.summary}</span>
                        <span className="block font-mono text-[10px] text-[var(--craft-text-muted)]">
                          {ev.actorName} · {formatShortDate(ev.timestamp)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </aside>
          </div>
        </>
      )}

      {/* Create Project Modal powered by PROJECTS_MANIFEST */}
      <Modal
        open={createOpen}
        title="New Project Context"
        subtitle="Fields and schema validation generated directly from PROJECTS_MANIFEST."
        onClose={() => setCreateOpen(false)}
      >
        <ManifestForm
          key={createOpen ? 'create-project-open' : 'create-project-closed'}
          manifest={PROJECTS_MANIFEST}
          mode="create"
          submitLabel="Create Project"
          onSubmit={handleCreateProject}
          onCancel={() => setCreateOpen(false)}
        />
      </Modal>

      {/* Record Decision Modal */}
      <Modal
        open={decisionOpen}
        title="Record Project Decision"
        subtitle="Decisions are permanently logged to project context and the Activity ledger."
        onClose={() => setDecisionOpen(false)}
      >
        <form onSubmit={handleAddDecision} className="space-y-3.5">
          <div>
            <label htmlFor="dec-title" className="block font-mono text-[10px] text-[var(--craft-text-muted)] mb-1">
              DECISION TITLE
            </label>
            <input
              id="dec-title"
              type="text"
              required
              value={decTitle}
              onChange={(e) => setDecTitle(e.target.value)}
              placeholder="e.g. Adopt binary delta framing for mobile sync"
              className="w-full border border-[var(--craft-border)] bg-[var(--craft-bg)] px-3 py-2 text-xs text-[var(--craft-text)]"
            />
          </div>
          <div>
            <label htmlFor="dec-status" className="block font-mono text-[10px] text-[var(--craft-text-muted)] mb-1">
              STATUS
            </label>
            <select
              id="dec-status"
              value={decStatus}
              onChange={(e) => setDecStatus(e.target.value as 'accepted' | 'proposed' | 'superseded')}
              className="w-full border border-[var(--craft-border)] bg-[var(--craft-bg)] px-3 py-2 text-xs text-[var(--craft-text)]"
            >
              <option value="accepted">Accepted</option>
              <option value="proposed">Proposed</option>
              <option value="superseded">Superseded</option>
            </select>
          </div>
          <div>
            <label htmlFor="dec-rationale" className="block font-mono text-[10px] text-[var(--craft-text-muted)] mb-1">
              RATIONALE & EVIDENCE
            </label>
            <textarea
              id="dec-rationale"
              rows={3}
              value={decRationale}
              onChange={(e) => setDecRationale(e.target.value)}
              placeholder="Why was this decision chosen and what tradeoffs were accepted?"
              className="w-full border border-[var(--craft-border)] bg-[var(--craft-bg)] px-3 py-2 text-xs text-[var(--craft-text)]"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setDecisionOpen(false)}
              className="px-4 py-2 border border-[var(--craft-border)] text-xs text-[var(--craft-text-secondary)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-[var(--craft-accent)] text-[var(--craft-accent-ink)] text-xs font-semibold cursor-pointer"
            >
              Record Decision
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
