import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Edit3,
  GitCompare,
  History,
  Link2,
  Network,
  Plus,
  RotateCcw,
  Star,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import type { KnowledgeItem } from '@craft/types';
import { formatCategoryLabel, formatShortDate } from '@craft/manifest';
import {
  buildSideBySideDiffRows,
  computeLineDiff,
  resolveKnowledgeByWikilink,
  resolveLiveBacklinks,
} from '@craft/core';
import {
  EmptyState,
  MarkdownDiffViewer,
  MarkdownView,
  WikilinkMarkdownEditor,
} from '@craft/ui';

export function KnowledgeDetailScreen() {
  const {
    activeWorkspace,
    activeKnowledgeId,
    navigate,
    createKnowledgePage,
    updateKnowledgePage,
    rollbackKnowledgeVersion,
    toggleFavoriteKnowledge,
    addKnowledgeClaim,
    openInspector,
  } = useWorkspace();

  const page =
    activeWorkspace.knowledge.find((k) => k.id === activeKnowledgeId) ??
    activeWorkspace.knowledge[0] ??
    null;

  const [editing, setEditing] = useState(false);
  const [draftContent, setDraftContent] = useState('');
  const [versionNote, setVersionNote] = useState('');
  const [comparingVersionId, setComparingVersionId] = useState<string | null>(null);

  const [claimInput, setClaimInput] = useState('');
  const [claimStatus, setClaimStatus] = useState<'verified' | 'claim'>('claim');
  const [claimSourceId, setClaimSourceId] = useState('');

  useEffect(() => {
    if (page) {
      setDraftContent(page.content);
      setEditing(false);
      setVersionNote('');
      setComparingVersionId(null);
    }
  }, [page?.id]);

  const resolvedTitles = useMemo(
    () => new Set(activeWorkspace.knowledge.map((k) => k.title.trim().toLowerCase())),
    [activeWorkspace.knowledge]
  );

  const wikilinkCandidates = useMemo(
    () =>
      activeWorkspace.knowledge
        .filter((k) => k.id !== page?.id)
        .map((k) => ({
          id: k.id,
          title: k.title,
          category: k.category,
          tags: k.tags,
        })),
    [activeWorkspace.knowledge, page?.id]
  );

  const liveBacklinks = useMemo(
    () => (page ? resolveLiveBacklinks(activeWorkspace, page.id) : []),
    [activeWorkspace, page]
  );

  if (!page) {
    return (
      <EmptyState
        title="No knowledge page selected."
        description="Return to the Knowledge library to select or create a canonical page."
        actionLabel="Browse Knowledge"
        onAction={() => navigate('knowledge')}
      />
    );
  }

  const referencedSources = activeWorkspace.sources.filter((s) =>
    page.sourceIds.includes(s.id)
  );
  const connectedProjects = activeWorkspace.projects.filter(
    (p) => p.knowledgeIds.includes(page.id) || page.projectIds.includes(p.id)
  );

  // Outgoing & incoming edges
  const outgoingEdges = activeWorkspace.edges.filter((e) => e.sourceId === page.id);
  const backlinkEdges = activeWorkspace.edges.filter((e) => e.targetId === page.id);

  const relatedKnowledgeIds = Array.from(
    new Set([
      ...outgoingEdges.map((e) => e.targetId),
      ...backlinkEdges.map((e) => e.sourceId),
    ])
  ).filter((id) => activeWorkspace.knowledge.some((k) => k.id === id && k.id !== page.id));

  const agentVersions = page.versions.filter((v) => v.authorType === 'agent');

  const resolveTitle = (id: string) =>
    activeWorkspace.knowledge.find((k) => k.id === id)?.title ??
    activeWorkspace.projects.find((p) => p.id === id)?.name ??
    activeWorkspace.sources.find((s) => s.id === id)?.title ??
    id;

  const handleWikilinkClick = (targetTitle: string) => {
    const existing = resolveKnowledgeByWikilink(activeWorkspace.knowledge, targetTitle);
    if (existing) {
      navigate('knowledge_detail', { knowledgeId: existing.id });
      return;
    }
    const createdId = createKnowledgePage({
      title: targetTitle,
      category: 'concept',
      summary: `Created via [[${targetTitle}]] reference from "${page.title}".`,
      content: `## Overview\nReferenced from [[${page.title}]].\n`,
      tags: ['wikilink'],
    });
    navigate('knowledge_detail', { knowledgeId: createdId });
  };

  const handleQuickCreateFromEditor = (title: string) => {
    createKnowledgePage({
      title,
      category: 'concept',
      summary: `Linked from "${page.title}" via [[${title}]].`,
      content: `## Overview\nCreated inline from [[${page.title}]].\n`,
      tags: ['wikilink'],
    });
  };

  const handleSaveMarkdown = (e: React.FormEvent) => {
    e.preventDefault();
    updateKnowledgePage(page.id, {
      content: draftContent,
      versionNote: versionNote || 'Manual canonical revision',
    });
    setEditing(false);
    setVersionNote('');
  };

  const handleAddClaim = (e: React.FormEvent) => {
    e.preventDefault();
    if (!claimInput.trim()) return;
    addKnowledgeClaim(page.id, claimInput, claimStatus, claimSourceId || undefined);
    setClaimInput('');
    setClaimSourceId('');
  };

  return (
    <div className="space-y-5 pb-8">
      {/* Breadcrumb & Primary Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--craft-border)] pb-3.5">
        <button
          type="button"
          onClick={() => navigate('knowledge')}
          className="inline-flex items-center gap-1.5 font-mono text-xs text-[var(--craft-text-secondary)] hover:text-[var(--craft-accent)] cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Knowledge / {formatCategoryLabel(page.category)}
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Verification status"
            value={page.verifiedStatus}
            onChange={(e) =>
              updateKnowledgePage(page.id, {
                verifiedStatus: e.target.value as KnowledgeItem['verifiedStatus'],
              })
            }
            className="border border-[var(--craft-border)] bg-[var(--craft-surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--craft-text)]"
          >
            <option value="verified">Status: Verified</option>
            <option value="draft">Status: Draft</option>
            <option value="contested">Status: Contested</option>
          </select>

          <button
            type="button"
            onClick={() => toggleFavoriteKnowledge(page.id)}
            aria-label={page.favorite ? 'Remove from favorites' : 'Add to favorites'}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-[var(--craft-border)] bg-[var(--craft-surface)] text-xs text-[var(--craft-text)] cursor-pointer"
          >
            <Star
              className={`h-3.5 w-3.5 ${
                page.favorite ? 'text-[var(--craft-accent)] fill-current' : 'text-[var(--craft-text-muted)]'
              }`}
            />
            {page.favorite ? 'Favorited' : 'Favorite'}
          </button>

          <button
            type="button"
            onClick={() => navigate('graph', { graphFocusId: page.id })}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[var(--craft-border-strong)] bg-[var(--craft-surface-raised)] text-xs font-medium text-[var(--craft-text)] hover:border-[var(--craft-accent)] cursor-pointer whitespace-nowrap"
          >
            <Network className="h-3.5 w-3.5 text-[var(--craft-accent)]" />
            Explore in Graph
          </button>
        </div>
      </div>

      {/* Main + Side Context Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main Column (8 cols) */}
        <div className="lg:col-span-8 space-y-6">
          {/* Canonical Header */}
          <header className="space-y-2.5">
            <p className="font-mono text-[11px] text-[var(--craft-text-muted)]">
              {page.id} · {formatCategoryLabel(page.category)} · Updated {formatShortDate(page.updatedAt)} by {page.updatedBy}
            </p>
            <h1 className="font-display text-3xl md:text-4xl font-bold tracking-tight text-[var(--craft-text)]">
              {page.title}
            </h1>
            <p className="text-base leading-relaxed text-[var(--craft-text-secondary)]">
              {page.summary}
            </p>
            {page.tags.length > 0 && (
              <p className="font-mono text-[11px] text-[var(--craft-text-muted)] pt-1">
                Tags: {page.tags.join(' · ')}
              </p>
            )}
          </header>

          {/* Canonical Markdown Content (Read or Wikilink Autocomplete Edit) */}
          <section className="border border-[var(--craft-border)] bg-[var(--craft-surface)] p-5 md:p-6">
            <div className="flex items-center justify-between border-b border-[var(--craft-border)] pb-3 mb-4">
              <h2 className="font-mono text-[11px] font-semibold tracking-[0.14em] text-[var(--craft-text-muted)]">
                CANONICAL KNOWLEDGE (MARKDOWN + WIKILINKS)
              </h2>
              {!editing ? (
                <button
                  type="button"
                  onClick={() => {
                    setDraftContent(page.content);
                    setEditing(true);
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--craft-accent)] hover:underline cursor-pointer"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Edit Markdown
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="text-xs text-[var(--craft-text-muted)] hover:text-[var(--craft-text)] cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>

            {editing ? (
              <form onSubmit={handleSaveMarkdown} className="space-y-3">
                <WikilinkMarkdownEditor
                  value={draftContent}
                  onChange={setDraftContent}
                  candidates={wikilinkCandidates}
                  onQuickCreatePage={handleQuickCreateFromEditor}
                />
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={versionNote}
                    onChange={(e) => setVersionNote(e.target.value)}
                    placeholder="Revision summary (recorded in version history)..."
                    className="flex-1 border border-[var(--craft-border)] bg-[var(--craft-bg)] px-3 py-2 text-xs text-[var(--craft-text)]"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[var(--craft-accent)] text-[var(--craft-accent-ink)] text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Save Version & Sync Links
                  </button>
                </div>
              </form>
            ) : (
              <MarkdownView
                content={page.content}
                onWikilinkClick={handleWikilinkClick}
                resolvedTitles={resolvedTitles}
              />
            )}
          </section>

          {/* Claims vs Verified Knowledge */}
          <section className="border border-[var(--craft-border)] bg-[var(--craft-surface)] p-5 space-y-4">
            <div className="flex items-baseline justify-between gap-2 border-b border-[var(--craft-border)] pb-3">
              <h2 className="font-mono text-[11px] font-semibold tracking-[0.14em] text-[var(--craft-text-muted)]">
                EVIDENCE & CLAIMS ({page.claims.length})
              </h2>
              <span className="font-mono text-[10px] text-[var(--craft-text-muted)]">
                Distinguishing verified findings from uncorroborated claims
              </span>
            </div>

            {page.claims.length === 0 ? (
              <p className="text-xs text-[var(--craft-text-muted)]">
                No discrete claims logged yet. Record a verified statement or open hypothesis below.
              </p>
            ) : (
              <div className="space-y-2.5">
                {page.claims.map((claim) => {
                  const src = claim.sourceId
                    ? activeWorkspace.sources.find((s) => s.id === claim.sourceId)
                    : null;
                  return (
                    <div
                      key={claim.id}
                      className="border border-[var(--craft-border)] bg-[var(--craft-bg)] p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                        <span
                          className={
                            claim.status === 'verified'
                              ? 'text-[var(--craft-lime)] font-semibold'
                              : 'text-[var(--craft-warn)] font-semibold'
                          }
                        >
                          {claim.status === 'verified' ? 'VERIFIED KNOWLEDGE' : 'UNVERIFIED CLAIM'}
                        </span>
                        <span className="text-[var(--craft-text-muted)]">
                          {formatShortDate(claim.updatedAt)}
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm text-[var(--craft-text)] leading-relaxed">
                        {claim.statement}
                      </p>
                      {src && (
                        <button
                          type="button"
                          onClick={() => openInspector({ kind: 'source', id: src.id })}
                          className="mt-2 font-mono text-[11px] text-[var(--craft-accent)] hover:underline cursor-pointer"
                        >
                          Source provenance: {src.title} ({src.integrityHash.slice(0, 15)})
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Add Claim / Verified Statement */}
            <form onSubmit={handleAddClaim} className="pt-3 border-t border-[var(--craft-border)] space-y-2">
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={claimInput}
                  onChange={(e) => setClaimInput(e.target.value)}
                  placeholder="Record a new verified finding or hypothesis..."
                  aria-label="Record a new claim or verified statement"
                  className="flex-1 border border-[var(--craft-border)] bg-[var(--craft-bg)] px-3 py-2 text-xs text-[var(--craft-text)]"
                />
                <select
                  aria-label="Statement verification level"
                  value={claimStatus}
                  onChange={(e) => setClaimStatus(e.target.value as 'verified' | 'claim')}
                  className="border border-[var(--craft-border)] bg-[var(--craft-bg)] px-2.5 py-2 text-xs text-[var(--craft-text)]"
                >
                  <option value="claim">Claim</option>
                  <option value="verified">Verified</option>
                </select>
                <select
                  aria-label="Attach source provenance"
                  value={claimSourceId}
                  onChange={(e) => setClaimSourceId(e.target.value)}
                  className="border border-[var(--craft-border)] bg-[var(--craft-bg)] px-2.5 py-2 text-xs text-[var(--craft-text)] max-w-[170px]"
                >
                  <option value="">No source link</option>
                  {activeWorkspace.sources.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1 px-3 py-2 bg-[var(--craft-surface-raised)] border border-[var(--craft-border-strong)] hover:border-[var(--craft-accent)] text-xs font-medium text-[var(--craft-text)] cursor-pointer whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add
                </button>
              </div>
            </form>
          </section>

          {/* Version History with Interactive Diff & 1-Click Rollback */}
          <section className="border border-[var(--craft-border)] bg-[var(--craft-surface)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--craft-border)] pb-3">
              <h2 className="flex items-center gap-2 font-mono text-[11px] font-semibold tracking-[0.14em] text-[var(--craft-text-muted)]">
                <History className="h-3.5 w-3.5" />
                VERSION HISTORY & ROLLBACK ({page.versions.length})
              </h2>
              {comparingVersionId && (
                <button
                  type="button"
                  onClick={() => setComparingVersionId(null)}
                  className="font-mono text-[11px] text-[var(--craft-text-muted)] hover:text-[var(--craft-text)] cursor-pointer"
                >
                  Close Diff
                </button>
              )}
            </div>

            {comparingVersionId && (() => {
              const ver = page.versions.find((v) => v.id === comparingVersionId);
              if (!ver) return null;
              const diff = computeLineDiff(ver.contentSnapshot, page.content);
              const rows = buildSideBySideDiffRows(diff.lines);
              return (
                <div className="space-y-2 border border-[var(--craft-accent)]/60 bg-[var(--craft-bg)] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-[11px] text-[var(--craft-accent)]">
                      DIFF: {ver.version} ({formatShortDate(ver.timestamp)}) → Current
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        rollbackKnowledgeVersion(page.id, ver.id);
                        setComparingVersionId(null);
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[var(--craft-accent)] text-[var(--craft-accent-ink)] text-[11px] font-semibold cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Restore {ver.version}
                    </button>
                  </div>
                  <MarkdownDiffViewer
                    lines={diff.lines}
                    sideBySideRows={rows}
                    additions={diff.additions}
                    deletions={diff.deletions}
                    beforeLabel={`Historical · ${ver.version}`}
                    afterLabel="Current Canonical"
                  />
                </div>
              );
            })()}

            <ol className="divide-y divide-[var(--craft-border)]">
              {page.versions.map((ver, idx) => {
                const isLatest = idx === 0;
                const isComparing = comparingVersionId === ver.id;
                return (
                  <li key={ver.id} className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-medium text-[var(--craft-text)]">
                        <span className="font-mono text-[var(--craft-accent)] mr-2">{ver.version}</span>
                        {ver.summary}
                        {isLatest && (
                          <span className="ml-2 font-mono text-[10px] text-[var(--craft-lime)]">
                            LATEST
                          </span>
                        )}
                      </p>
                      <p className="mt-0.5 font-mono text-[10px] text-[var(--craft-text-muted)]">
                        {ver.author} ({ver.authorType}) · {formatShortDate(ver.timestamp)}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setComparingVersionId(isComparing ? null : ver.id)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 border font-mono text-[10px] cursor-pointer ${
                          isComparing
                            ? 'border-[var(--craft-accent)] bg-[var(--craft-accent)]/15 text-[var(--craft-accent)]'
                            : 'border-[var(--craft-border)] text-[var(--craft-text-secondary)] hover:text-[var(--craft-text)]'
                        }`}
                      >
                        <GitCompare className="h-3 w-3" />
                        {isComparing ? 'Hide Diff' : 'Compare Diff'}
                      </button>
                      {!isLatest && (
                        <button
                          type="button"
                          onClick={() => rollbackKnowledgeVersion(page.id, ver.id)}
                          aria-label={`Rollback to ${ver.version}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 border border-[var(--craft-border-strong)] bg-[var(--craft-surface-raised)] font-mono text-[10px] text-[var(--craft-text)] hover:border-[var(--craft-accent)] hover:text-[var(--craft-accent)] cursor-pointer"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Rollback
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        </div>

        {/* Right Side Context Panel (4 cols) */}
        <aside className="lg:col-span-4 space-y-4">
          {/* Related Knowledge */}
          <div className="border border-[var(--craft-border)] bg-[var(--craft-surface)] p-4 space-y-2.5">
            <h3 className="font-mono text-[10px] font-semibold tracking-[0.12em] text-[var(--craft-text-muted)]">
              RELATED KNOWLEDGE ({relatedKnowledgeIds.length})
            </h3>
            {relatedKnowledgeIds.length === 0 ? (
              <p className="text-xs text-[var(--craft-text-muted)]">No directly linked pages yet.</p>
            ) : (
              <ul className="space-y-1.5">
                {relatedKnowledgeIds.map((rid) => (
                  <li key={rid}>
                    <button
                      type="button"
                      onClick={() => navigate('knowledge_detail', { knowledgeId: rid })}
                      className="text-xs font-medium text-[var(--craft-text)] hover:text-[var(--craft-accent)] text-left cursor-pointer"
                    >
                      {resolveTitle(rid)}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Live Backlinks (Inline [[wikilinks]] + Explicit Graph Edges) */}
          <div className="border border-[var(--craft-border)] bg-[var(--craft-surface)] p-4 space-y-2.5">
            <h3 className="font-mono text-[10px] font-semibold tracking-[0.12em] text-[var(--craft-text-muted)] flex items-center gap-1.5">
              <Link2 className="h-3 w-3 text-[var(--craft-accent)]" aria-hidden="true" />
              LIVE BACKLINKS ({liveBacklinks.length})
            </h3>
            {liveBacklinks.length === 0 ? (
              <p className="text-xs text-[var(--craft-text-muted)]">
                No incoming [[wikilinks]] or graph edges reference this page yet.
              </p>
            ) : (
              <ul className="space-y-2.5 text-xs">
                {liveBacklinks.map((bl) => {
                  const isKnowledgeSource = activeWorkspace.knowledge.some(
                    (k) => k.id === bl.sourcePageId
                  );
                  const isProjectSource = activeWorkspace.projects.some(
                    (p) => p.id === bl.sourcePageId
                  );
                  return (
                    <li
                      key={bl.id}
                      className="border-b border-[var(--craft-border)] pb-2.5 last:border-b-0 last:pb-0"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (isKnowledgeSource) {
                              navigate('knowledge_detail', { knowledgeId: bl.sourcePageId });
                            } else if (isProjectSource) {
                              navigate('projects', { projectId: bl.sourcePageId });
                            } else {
                              openInspector({ kind: 'source', id: bl.sourcePageId });
                            }
                          }}
                          className="font-medium text-[var(--craft-text)] hover:text-[var(--craft-accent)] text-left cursor-pointer truncate"
                        >
                          {bl.sourcePageTitle}
                        </button>
                        <span
                          className={`font-mono text-[9px] uppercase shrink-0 ${
                            bl.kind === 'wikilink'
                              ? 'text-[var(--craft-accent)]'
                              : 'text-[var(--craft-lime)]'
                          }`}
                        >
                          {bl.relation}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--craft-text-muted)] mt-1 leading-snug">
                        {bl.snippet}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Referenced Sources */}
          <div className="border border-[var(--craft-border)] bg-[var(--craft-surface)] p-4 space-y-2.5">
            <h3 className="font-mono text-[10px] font-semibold tracking-[0.12em] text-[var(--craft-text-muted)]">
              REFERENCED SOURCES ({referencedSources.length})
            </h3>
            {referencedSources.length === 0 ? (
              <p className="text-xs text-[var(--craft-text-muted)]">No primary sources linked yet.</p>
            ) : (
              <ul className="space-y-2 text-xs">
                {referencedSources.map((src) => (
                  <li key={src.id}>
                    <button
                      type="button"
                      onClick={() => openInspector({ kind: 'source', id: src.id })}
                      className="text-left hover:text-[var(--craft-accent)] cursor-pointer"
                    >
                      <p className="font-medium text-[var(--craft-text)]">{src.title}</p>
                      <p className="font-mono text-[10px] text-[var(--craft-text-muted)]">
                        {src.type} · {src.integrityHash.slice(0, 15)}
                      </p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Connected Projects */}
          <div className="border border-[var(--craft-border)] bg-[var(--craft-surface)] p-4 space-y-2.5">
            <h3 className="font-mono text-[10px] font-semibold tracking-[0.12em] text-[var(--craft-text-muted)]">
              CONNECTED PROJECTS ({connectedProjects.length})
            </h3>
            {connectedProjects.length === 0 ? (
              <p className="text-xs text-[var(--craft-text-muted)]">Not attached to any active project.</p>
            ) : (
              <ul className="space-y-1.5 text-xs">
                {connectedProjects.map((proj) => (
                  <li key={proj.id}>
                    <button
                      type="button"
                      onClick={() => navigate('projects', { projectId: proj.id })}
                      className="text-left font-medium text-[var(--craft-text)] hover:text-[var(--craft-accent)] cursor-pointer"
                    >
                      <span className="font-mono text-[10px] text-[var(--craft-accent)] mr-1.5">
                        {proj.code}
                      </span>
                      {proj.name}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Agent Modification History */}
          <div className="border border-[var(--craft-border)] bg-[var(--craft-surface)] p-4 space-y-2.5">
            <h3 className="font-mono text-[10px] font-semibold tracking-[0.12em] text-[var(--craft-text-muted)]">
              AGENT MODIFICATION HISTORY ({agentVersions.length})
            </h3>
            {agentVersions.length === 0 ? (
              <p className="text-xs text-[var(--craft-text-muted)]">
                No agent writes recorded on this page.
              </p>
            ) : (
              <ul className="space-y-2 text-xs">
                {agentVersions.map((v) => (
                  <li key={v.id}>
                    <p className="font-medium text-[var(--craft-text)]">{v.author}</p>
                    <p className="text-[11px] text-[var(--craft-text-secondary)]">{v.summary}</p>
                    <p className="font-mono text-[10px] text-[var(--craft-text-muted)]">
                      {v.version} · {formatShortDate(v.timestamp)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
