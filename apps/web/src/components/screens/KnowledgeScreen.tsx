import React, { useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Cpu,
  Download,
  Network,
  Plus,
  Star,
  Upload,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import type { KnowledgeCategory, KnowledgeItem } from '@craft/types';
import { KNOWLEDGE_MANIFEST, getScreenManifest } from '@craft/manifest';
import { analyzeKnowledgeHealth } from '@craft/core';
import {
  CollectionDataGrid,
  EmptyState,
  ManifestFilterBar,
  ManifestForm,
  ManifestScreenHeader,
  Modal,
} from '@craft/ui';

export function KnowledgeScreen() {
  const {
    activeWorkspace,
    navigate,
    openInspector,
    toggleFavoriteKnowledge,
    createKnowledgePage,
    setCaptureModalOpen,
    reindexSemanticVectors,
    exportMarkdownVault,
    importMarkdownVault,
  } = useWorkspace();

  const screen = getScreenManifest('knowledge');

  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [sortField, setSortField] = useState<string>('updatedAt');
  const [sortDir, setSortDir] = useState<'ASC' | 'DESC'>('DESC');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [radarOpen, setRadarOpen] = useState(true);
  const [indexing, setIndexing] = useState(false);
  const vaultImportRef = useRef<HTMLInputElement | null>(null);

  const health = useMemo(
    () => analyzeKnowledgeHealth(activeWorkspace),
    [activeWorkspace]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const category = filters.category && filters.category !== 'all' ? filters.category : null;
    const status =
      filters.verifiedStatus && filters.verifiedStatus !== 'all' ? filters.verifiedStatus : null;

    const list = activeWorkspace.knowledge.filter((item) => {
      if (category && item.category !== category) return false;
      if (status && item.verifiedStatus !== status) return false;
      if (favoritesOnly && !item.favorite) return false;
      if (q) {
        const hay = `${item.title} ${item.summary} ${item.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      const av = (a as Record<string, any>)[sortField];
      const bv = (b as Record<string, any>)[sortField];
      const cmp =
        sortField === 'updatedAt'
          ? Date.parse(String(av)) - Date.parse(String(bv))
          : String(av ?? '').localeCompare(String(bv ?? ''));
      return sortDir === 'ASC' ? cmp : -cmp;
    });
  }, [activeWorkspace.knowledge, filters, favoritesOnly, search, sortField, sortDir]);

  const handleSortChange = (field: string) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'ASC' ? 'DESC' : 'ASC'));
    } else {
      setSortField(field);
      setSortDir('ASC');
    }
  };

  const handleCreate = (data: Record<string, any>) => {
    const createdId = createKnowledgePage({
      title: String(data.title ?? ''),
      category: (data.category ?? 'concept') as KnowledgeCategory,
      summary: String(data.summary ?? data.title ?? ''),
      content: String(data.content ?? `## Overview\n${data.summary ?? data.title ?? ''}`),
      tags: Array.isArray(data.tags) ? data.tags : [],
    });
    setCreateOpen(false);
    navigate('knowledge_detail', { knowledgeId: createdId });
  };

  const handleReindexVectors = async () => {
    setIndexing(true);
    await reindexSemanticVectors();
    setIndexing(false);
  };

  const handleVaultFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const entries: Array<{ path: string; markdown: string }> = [];
    for (let i = 0; i < files.length; i += 1) {
      const f = files[i];
      const text = await f.text();
      if (f.name.endsWith('.json')) {
        try {
          const parsed = JSON.parse(text);
          if (Array.isArray(parsed?.files)) {
            for (const item of parsed.files) {
              if (typeof item?.path === 'string' && typeof item?.markdown === 'string') {
                entries.push({ path: item.path, markdown: item.markdown });
              }
            }
          }
        } catch {
          // ignore invalid json
        }
      } else {
        entries.push({ path: f.name, markdown: text });
      }
    }
    e.target.value = '';
    if (entries.length > 0) {
      await importMarkdownVault(entries);
    }
  };

  return (
    <div className="space-y-5 pb-8">
      <ManifestScreenHeader
        screen={screen}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={indexing}
              onClick={() => void handleReindexVectors()}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-[var(--craft-border-strong)] bg-[var(--craft-surface)] text-xs font-medium text-[var(--craft-text)] hover:border-[var(--craft-accent)] disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <Cpu className="h-3.5 w-3.5 text-[var(--craft-accent)]" aria-hidden="true" />
              {indexing ? 'Indexing...' : 'Semantic Index'}
            </button>

            <button
              type="button"
              onClick={() => void exportMarkdownVault()}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-[var(--craft-border-strong)] bg-[var(--craft-surface)] text-xs font-medium text-[var(--craft-text)] hover:border-[var(--craft-accent)] cursor-pointer whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export Vault
            </button>

            <input
              ref={vaultImportRef}
              type="file"
              accept=".md,.markdown,.txt,.json"
              multiple
              onChange={(e) => void handleVaultFilesSelected(e)}
              className="hidden"
              aria-label="Import Obsidian Markdown files or CRAFT vault bundle"
            />
            <button
              type="button"
              onClick={() => vaultImportRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-[var(--craft-border-strong)] bg-[var(--craft-surface)] text-xs font-medium text-[var(--craft-text)] hover:border-[var(--craft-accent)] cursor-pointer whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              Import .md
            </button>

            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[var(--craft-accent)] text-[var(--craft-accent-ink)] text-xs font-semibold hover:opacity-90 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              New Knowledge Page
            </button>
          </div>
        }
      />

      {/* Epistemic Knowledge Health & Contradiction Radar */}
      {activeWorkspace.knowledge.length > 0 && (
        <section
          aria-label="Knowledge Health and Contradiction Radar"
          className="border border-[var(--craft-border)] bg-[var(--craft-surface)]"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[var(--craft-border)]">
            <button
              type="button"
              onClick={() => setRadarOpen((prev) => !prev)}
              aria-expanded={radarOpen}
              className="inline-flex items-center gap-2 text-left cursor-pointer"
            >
              {radarOpen ? (
                <ChevronDown className="h-3.5 w-3.5 text-[var(--craft-text-muted)]" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 text-[var(--craft-text-muted)]" />
              )}
              <Activity className="h-3.5 w-3.5 text-[var(--craft-accent)]" aria-hidden="true" />
              <span className="font-mono text-[11px] font-semibold tracking-[0.14em] text-[var(--craft-text)]">
                EPISTEMIC HEALTH & CONTRADICTION RADAR
              </span>
            </button>

            <div className="flex flex-wrap items-center gap-4 font-mono text-[11px]">
              <span
                className={
                  health.score >= 80
                    ? 'text-[var(--craft-lime)] font-semibold'
                    : health.score >= 60
                      ? 'text-[var(--craft-accent)] font-semibold'
                      : 'text-[var(--craft-danger)] font-semibold'
                }
              >
                HEALTH {health.score}%
              </span>
              <span className="text-[var(--craft-text-secondary)]">
                Verified: {Math.round(health.verifiedRatio)}%
              </span>
              <span className="text-[var(--craft-text-secondary)]">
                Orphans: {health.orphanCount}
              </span>
              <span className="text-[var(--craft-text-secondary)]">
                Red Links: {health.unresolvedLinkCount}
              </span>
              <span
                className={
                  health.contradictionCount > 0
                    ? 'text-[var(--craft-danger)] font-semibold'
                    : 'text-[var(--craft-text-muted)]'
                }
              >
                Contradictions: {health.contradictionCount}
              </span>
            </div>
          </div>

          {radarOpen && (
            <div className="p-4 space-y-2.5">
              {health.issues.length === 0 ? (
                <p className="text-xs text-[var(--craft-lime)] font-mono">
                  All knowledge pages are linked, verified, and free of unresolved wikilinks or detected contradictions.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {health.issues.slice(0, 6).map((issue) => (
                    <div
                      key={issue.id}
                      className="border border-[var(--craft-border)] bg-[var(--craft-bg)] p-3 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-1.5 font-mono text-[10px]">
                          <AlertTriangle
                            className={`h-3 w-3 shrink-0 ${
                              issue.severity === 'high'
                                ? 'text-[var(--craft-danger)]'
                                : issue.severity === 'medium'
                                  ? 'text-[var(--craft-warn)]'
                                  : 'text-[var(--craft-text-muted)]'
                            }`}
                          />
                          <span className="uppercase text-[var(--craft-text-muted)]">
                            {issue.kind.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <p className="text-xs font-medium text-[var(--craft-text)] leading-snug">
                          {issue.title}
                        </p>
                        <p className="text-[11px] text-[var(--craft-text-secondary)] leading-snug">
                          {issue.detail}
                        </p>
                      </div>

                      <div className="shrink-0 flex flex-col gap-1">
                        {issue.kind === 'unresolved_wikilink' && issue.missingWikilinkTitle ? (
                          <button
                            type="button"
                            onClick={() => {
                              const newId = createKnowledgePage({
                                title: issue.missingWikilinkTitle!,
                                category: 'concept',
                                summary: `Created to resolve [[${issue.missingWikilinkTitle}]] referenced from ${issue.pageTitle}.`,
                                content: `## Overview\nCanonical entry created from Epistemic Health Radar to resolve [[${issue.missingWikilinkTitle}]].\n`,
                                tags: ['health-resolved'],
                              });
                              navigate('knowledge_detail', { knowledgeId: newId });
                            }}
                            className="px-2 py-1 border border-[var(--craft-accent)] text-[10px] font-mono text-[var(--craft-accent)] hover:bg-[var(--craft-accent)]/10 cursor-pointer whitespace-nowrap"
                          >
                            Create Page
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              navigate('knowledge_detail', { knowledgeId: issue.pageId })
                            }
                            className="px-2 py-1 border border-[var(--craft-border-strong)] text-[10px] font-mono text-[var(--craft-text)] hover:border-[var(--craft-accent)] cursor-pointer whitespace-nowrap"
                          >
                            Inspect
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      <ManifestFilterBar
        manifest={KNOWLEDGE_MANIFEST}
        search={search}
        onSearchChange={setSearch}
        filters={filters}
        onFilterChange={(field, value) => setFilters((prev) => ({ ...prev, [field]: value }))}
        primaryFilterField="category"
        extraActions={
          <button
            type="button"
            onClick={() => setFavoritesOnly((prev) => !prev)}
            aria-pressed={favoritesOnly}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border cursor-pointer whitespace-nowrap shrink-0 ${
              favoritesOnly
                ? 'border-[var(--craft-accent)] bg-[var(--craft-surface-raised)] text-[var(--craft-text)]'
                : 'border-[var(--craft-border)] bg-[var(--craft-surface)] text-[var(--craft-text-secondary)] hover:text-[var(--craft-text)]'
            }`}
          >
            <Star
              className={`h-3.5 w-3.5 ${favoritesOnly ? 'text-[var(--craft-accent)] fill-current' : ''}`}
              aria-hidden="true"
            />
            Favorites
          </button>
        }
      />

      {activeWorkspace.knowledge.length === 0 ? (
        <EmptyState
          title="Your brain starts here."
          description="Import a source, capture an idea, or create your first canonical concept page."
          actionLabel="Create First Concept"
          onAction={() => setCreateOpen(true)}
          secondaryActionLabel="Capture a Source"
          onSecondaryAction={() => setCaptureModalOpen(true)}
        />
      ) : (
        <CollectionDataGrid<KnowledgeItem>
          manifest={KNOWLEDGE_MANIFEST}
          records={filtered}
          sortField={sortField}
          sortDir={sortDir}
          onSortChange={handleSortChange}
          onSelectRow={(item) => navigate('knowledge_detail', { knowledgeId: item.id })}
          emptyTitle="No matching knowledge pages."
          emptyDescription="Adjust your active category tab, status filter, or search query."
          emptyActionLabel="Clear Filters"
          onEmptyAction={() => {
            setFilters({});
            setSearch('');
            setFavoritesOnly(false);
          }}
          renderCell={(field, item) => {
            if (field.name === 'favorite') {
              return (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleFavoriteKnowledge(item.id);
                  }}
                  aria-label={
                    item.favorite ? `Remove ${item.title} from favorites` : `Favorite ${item.title}`
                  }
                  className="p-1 text-[var(--craft-text-muted)] hover:text-[var(--craft-accent)] cursor-pointer"
                >
                  <Star
                    className={`h-3.5 w-3.5 ${
                      item.favorite ? 'text-[var(--craft-accent)] fill-current' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>
              );
            }
            return undefined;
          }}
          renderRowActions={(item) => (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => openInspector({ kind: 'knowledge', id: item.id })}
                className="px-2 py-1 border border-[var(--craft-border)] text-[11px] text-[var(--craft-text-secondary)] hover:text-[var(--craft-text)] hover:border-[var(--craft-border-strong)] cursor-pointer whitespace-nowrap"
              >
                Inspect
              </button>
              <button
                type="button"
                onClick={() => navigate('graph', { graphFocusId: item.id })}
                aria-label={`Explore ${item.title} in Graph`}
                className="p-1.5 border border-[var(--craft-border)] text-[var(--craft-text-secondary)] hover:text-[var(--craft-accent)] hover:border-[var(--craft-border-strong)] cursor-pointer"
              >
                <Network className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => navigate('knowledge_detail', { knowledgeId: item.id })}
                className="inline-flex items-center gap-1 px-2.5 py-1 border border-[var(--craft-border-strong)] bg-[var(--craft-surface-raised)] text-[11px] font-medium text-[var(--craft-text)] hover:border-[var(--craft-accent)] cursor-pointer whitespace-nowrap"
              >
                Read
                <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>
          )}
        />
      )}

      {/* Create Knowledge Page Modal powered by @craft/manifest ManifestForm */}
      <Modal
        open={createOpen}
        title="New Canonical Knowledge Page"
        subtitle="Fields and validation rules generated directly from KNOWLEDGE_MANIFEST."
        onClose={() => setCreateOpen(false)}
      >
        <ManifestForm
          key={createOpen ? 'create-knowledge-open' : 'create-knowledge-closed'}
          manifest={KNOWLEDGE_MANIFEST}
          mode="create"
          submitLabel="Create Page"
          onSubmit={handleCreate}
          onCancel={() => setCreateOpen(false)}
        />
      </Modal>
    </div>
  );
}
