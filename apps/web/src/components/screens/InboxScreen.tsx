import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  GitMerge,
  Trash2,
  Wand2,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import type { IngestionStatus, KnowledgeCategory } from '@craft/types';
import {
  KNOWLEDGE_CATEGORIES,
  formatCategoryLabel,
  formatShortDate,
  formatStatusLabel,
  getScreenManifest,
} from '@craft/manifest';
import { EmptyState, ErrorBanner, ManifestScreenHeader } from '@craft/ui';
import { UniversalCapture } from '../capture/UniversalCapture';

export function InboxScreen() {
  const {
    activeWorkspace,
    activeInboxId,
    setActiveInboxId,
    approveInboxItem,
    batchApproveInbox,
    rejectInboxItem,
    runInboxAiExtraction,
    navigate,
  } = useWorkspace();

  const [statusFilter, setStatusFilter] = useState<IngestionStatus | 'all'>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState<KnowledgeCategory>('concept');
  const [mergeTargetId, setMergeTargetId] = useState<string>('');

  const filteredQueue = useMemo(() => {
    if (statusFilter === 'all') return activeWorkspace.inbox;
    return activeWorkspace.inbox.filter((i) => i.status === statusFilter);
  }, [activeWorkspace.inbox, statusFilter]);

  const activeItem = useMemo(() => {
    return (
      filteredQueue.find((i) => i.id === activeInboxId) ??
      filteredQueue[0] ??
      null
    );
  }, [filteredQueue, activeInboxId]);

  useEffect(() => {
    if (activeItem) {
      setEditTitle(activeItem.title);
      setEditCategory(activeItem.suggestedCategory);
      setMergeTargetId(activeItem.duplicateWarning?.existingKnowledgeId ?? '');
    }
  }, [activeItem?.id, activeItem?.title, activeItem?.suggestedCategory]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const inboxScreen = getScreenManifest('inbox');

  return (
    <div className="space-y-5 pb-8">
      <ManifestScreenHeader
        screen={inboxScreen}
        actions={
          selectedIds.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                batchApproveInbox(selectedIds);
                setSelectedIds([]);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[var(--craft-accent)] text-[var(--craft-accent-ink)] text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              Compile {selectedIds.length} Selected
            </button>
          ) : undefined
        }
      />

      {/* Inline capture bar */}
      <UniversalCapture compact hideInboxLink onCaptured={(id) => setActiveInboxId(id)} />

      {/* Status filter controls */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            ['all', `All (${activeWorkspace.inbox.length})`],
            ['new', 'New'],
            ['ready_for_review', 'Ready for review'],
            ['needs_attention', 'Needs attention'],
            ['failed', 'Failed'],
          ] as Array<[IngestionStatus | 'all', string]>
        ).map(([val, label]) => (
          <button
            key={val}
            type="button"
            onClick={() => setStatusFilter(val)}
            className={`px-3 py-1.5 text-xs font-medium border cursor-pointer whitespace-nowrap ${
              statusFilter === val
                ? 'border-[var(--craft-accent)] bg-[var(--craft-surface-raised)] text-[var(--craft-text)]'
                : 'border-[var(--craft-border)] bg-transparent text-[var(--craft-text-secondary)] hover:text-[var(--craft-text)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {filteredQueue.length === 0 ? (
        <EmptyState
          title="No items waiting in this queue."
          description="Use Universal Capture above to paste a URL, drop a file, or jot down a quick memory for AI extraction and review."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Split Pane: Compact Source Queue */}
          <div className="lg:col-span-5 border border-[var(--craft-border)] bg-[var(--craft-surface)] divide-y divide-[var(--craft-border)]">
            {filteredQueue.map((item) => {
              const isCurrent = activeItem?.id === item.id;
              const isChecked = selectedIds.includes(item.id);
              return (
                <div
                  key={item.id}
                  className={`flex items-start gap-3 p-3.5 transition-colors ${
                    isCurrent ? 'bg-[var(--craft-surface-raised)]' : 'hover:bg-[var(--craft-surface-raised)]/50'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => toggleSelect(item.id)}
                    aria-label={`Select ${item.title}`}
                    className="mt-1 accent-[var(--craft-accent)] cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() => setActiveInboxId(item.id)}
                    className="flex-1 text-left min-w-0 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                      <span
                        className={
                          item.status === 'failed'
                            ? 'text-[var(--craft-danger)] font-semibold'
                            : item.status === 'needs_attention'
                              ? 'text-[var(--craft-accent)] font-semibold'
                              : item.status === 'ready_for_review'
                                ? 'text-[var(--craft-lime)] font-semibold'
                                : 'text-[var(--craft-text-muted)]'
                        }
                      >
                        {formatStatusLabel(item.status)}
                      </span>
                      <span className="text-[var(--craft-text-muted)]">
                        {item.type} · {formatShortDate(item.receivedAt)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-semibold text-[var(--craft-text)] leading-snug">
                      {item.title}
                    </p>
                    <p className="mt-1 text-[11px] text-[var(--craft-text-secondary)] line-clamp-2">
                      {item.aiSummary}
                    </p>
                  </button>
                </div>
              );
            })}
          </div>

          {/* Right Split Pane: Detail Preview, AI Extraction & Review Controls */}
          {activeItem && (
            <div className="lg:col-span-7 border border-[var(--craft-border-strong)] bg-[var(--craft-surface)] p-5 space-y-5">
              {/* Top Meta + Re-run AI */}
              <div className="flex flex-wrap sm:flex-nowrap items-start justify-between gap-3 border-b border-[var(--craft-border)] pb-4">
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-[11px] text-[var(--craft-text-muted)]">
                    {activeItem.type.toUpperCase()} · {activeItem.origin} · {formatShortDate(activeItem.receivedAt)}
                  </p>
                  <h2 className="mt-1 font-display text-xl font-bold text-[var(--craft-text)]">
                    {activeItem.title}
                  </h2>
                </div>
                <button
                  type="button"
                  disabled={activeItem.status === 'processing'}
                  onClick={() => void runInboxAiExtraction(activeItem.id)}
                  className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 border border-[var(--craft-border-strong)] bg-[var(--craft-surface-raised)] text-xs font-medium text-[var(--craft-text)] hover:border-[var(--craft-accent)] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <Wand2 className="h-3.5 w-3.5 text-[var(--craft-accent)]" />
                  {activeItem.status === 'processing' ? 'Extracting...' : 'Run AI Extraction'}
                </button>
              </div>

              {activeItem.errorMessage && (
                <ErrorBanner
                  message={activeItem.errorMessage}
                  onRetry={() => void runInboxAiExtraction(activeItem.id)}
                />
              )}

              {/* Duplicate & Conflict Warnings */}
              {activeItem.duplicateWarning && (
                <div className="border border-[var(--craft-warn)] bg-[var(--craft-surface-raised)] p-3.5 text-xs">
                  <div className="flex items-center gap-2 font-semibold text-[var(--craft-warn)]">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    Duplicate Overlap Detected
                  </div>
                  <p className="mt-1 text-[var(--craft-text-secondary)]">
                    {activeItem.duplicateWarning.reason}
                  </p>
                </div>
              )}

              {activeItem.conflictWarning && (
                <div className="border border-[var(--craft-danger)] bg-[var(--craft-surface-raised)] p-3.5 text-xs">
                  <div className="flex items-center gap-2 font-semibold text-[var(--craft-danger)]">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    Potential Contradiction Warning
                  </div>
                  <p className="mt-1 text-[var(--craft-text-secondary)]">
                    {activeItem.conflictWarning}
                  </p>
                </div>
              )}

              {/* Editable Compilation Targets */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="inbox-edit-title"
                    className="block font-mono text-[10px] tracking-[0.12em] text-[var(--craft-text-muted)] mb-1"
                  >
                    CANONICAL TITLE
                  </label>
                  <input
                    id="inbox-edit-title"
                    type="text"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full border border-[var(--craft-border)] bg-[var(--craft-bg)] px-3 py-2 text-xs text-[var(--craft-text)] focus:border-[var(--craft-accent)] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="inbox-edit-category"
                    className="block font-mono text-[10px] tracking-[0.12em] text-[var(--craft-text-muted)] mb-1"
                  >
                    SUGGESTED CLASSIFICATION
                  </label>
                  <select
                    id="inbox-edit-category"
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value as KnowledgeCategory)}
                    className="w-full border border-[var(--craft-border)] bg-[var(--craft-bg)] px-3 py-2 text-xs text-[var(--craft-text)] focus:border-[var(--craft-accent)] focus:outline-none"
                  >
                    {KNOWLEDGE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {formatCategoryLabel(c)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* AI Extraction Summary & Claims */}
              <div className="space-y-3">
                <div>
                  <p className="font-mono text-[10px] tracking-[0.12em] text-[var(--craft-text-muted)]">
                    EXTRACTION SUMMARY
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-[var(--craft-text)]">
                    {activeItem.aiSummary}
                  </p>
                </div>

                {activeItem.extractedClaims.length > 0 && (
                  <div>
                    <p className="font-mono text-[10px] tracking-[0.12em] text-[var(--craft-text-muted)] mb-1.5">
                      EXTRACTED CLAIMS ({activeItem.extractedClaims.length})
                    </p>
                    <ul className="space-y-1.5">
                      {activeItem.extractedClaims.map((claim, idx) => (
                        <li
                          key={idx}
                          className="border border-[var(--craft-border)] bg-[var(--craft-bg)] px-3 py-2 text-xs flex items-start justify-between gap-3"
                        >
                          <span className="text-[var(--craft-text-secondary)]">
                            {claim.statement}
                          </span>
                          <span
                            className={`font-mono text-[10px] shrink-0 ${
                              claim.status === 'verified'
                                ? 'text-[var(--craft-lime)]'
                                : 'text-[var(--craft-text-muted)]'
                            }`}
                          >
                            {claim.status}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Related Knowledge Links */}
                <div>
                  <p className="font-mono text-[10px] tracking-[0.12em] text-[var(--craft-text-muted)] mb-1.5">
                    RELATED KNOWLEDGE ({activeItem.relatedKnowledgeIds.length})
                  </p>
                  {activeItem.relatedKnowledgeIds.length === 0 ? (
                    <p className="text-xs text-[var(--craft-text-muted)]">
                      No direct overlaps identified yet.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-3 text-xs">
                      {activeItem.relatedKnowledgeIds.map((kid) => {
                        const page = activeWorkspace.knowledge.find((k) => k.id === kid);
                        if (!page) return null;
                        return (
                          <button
                            key={kid}
                            type="button"
                            onClick={() => navigate('knowledge_detail', { knowledgeId: kid })}
                            className="text-[var(--craft-accent)] underline underline-offset-4 hover:opacity-80 cursor-pointer"
                          >
                            {page.title}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Original Raw Source Preview */}
                <div>
                  <p className="font-mono text-[10px] tracking-[0.12em] text-[var(--craft-text-muted)] mb-1">
                    ORIGINAL CAPTURED SOURCE (PRESERVED VERBATIM)
                  </p>
                  <pre className="max-h-36 overflow-y-auto whitespace-pre-wrap border border-[var(--craft-border)] bg-[var(--craft-bg)] p-3 font-mono text-[11px] text-[var(--craft-text-secondary)]">
                    {activeItem.rawContent}
                  </pre>
                </div>
              </div>

              {/* Action Bar: Approve & Compile / Merge / Reject */}
              <div className="pt-4 border-t border-[var(--craft-border)] space-y-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      approveInboxItem(activeItem.id, {
                        title: editTitle,
                        category: editCategory,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[var(--craft-accent)] text-[var(--craft-accent-ink)] text-xs font-semibold hover:opacity-90 cursor-pointer whitespace-nowrap"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Approve & Compile
                  </button>

                  {activeWorkspace.knowledge.length > 0 && (
                    <div className="flex items-center gap-1.5">
                      <select
                        aria-label="Select existing knowledge page to merge into"
                        value={mergeTargetId}
                        onChange={(e) => setMergeTargetId(e.target.value)}
                        className="border border-[var(--craft-border-strong)] bg-[var(--craft-bg)] px-2.5 py-2 text-xs text-[var(--craft-text)] max-w-[200px]"
                      >
                        <option value="">Merge into page...</option>
                        {activeWorkspace.knowledge.map((k) => (
                          <option key={k.id} value={k.id}>
                            {k.title}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={!mergeTargetId}
                        onClick={() =>
                          mergeTargetId &&
                          approveInboxItem(activeItem.id, {
                            title: editTitle,
                            mergeIntoKnowledgeId: mergeTargetId,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-2 border border-[var(--craft-border-strong)] bg-[var(--craft-surface-raised)] text-xs font-medium text-[var(--craft-text)] hover:border-[var(--craft-accent)] disabled:opacity-40 cursor-pointer whitespace-nowrap"
                      >
                        <GitMerge className="h-3.5 w-3.5" />
                        Merge
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => rejectInboxItem(activeItem.id)}
                    className="ml-auto inline-flex items-center gap-1.5 px-3 py-2 border border-[var(--craft-border)] text-xs text-[var(--craft-danger)] hover:bg-[var(--craft-surface-raised)] cursor-pointer whitespace-nowrap"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Reject
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
