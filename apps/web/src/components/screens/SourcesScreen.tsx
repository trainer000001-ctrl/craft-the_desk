import { useMemo, useState } from 'react';
import { ExternalLink, Plus, ShieldCheck } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import type { SourceItem, SourceType } from '@craft/types';
import {
  SOURCES_MANIFEST,
  getSafeHref,
  getScreenManifest,
} from '@craft/manifest';
import {
  CollectionDataGrid,
  EmptyState,
  ManifestFilterBar,
  ManifestForm,
  ManifestScreenHeader,
  Modal,
} from '@craft/ui';

export function SourcesScreen() {
  const { activeWorkspace, openInspector, createSourceItem } = useWorkspace();
  const screen = getScreenManifest('sources');

  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [sortField, setSortField] = useState<string>('receivedAt');
  const [sortDir, setSortDir] = useState<'ASC' | 'DESC'>('DESC');
  const [addOpen, setAddOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const typeFilter = filters.type && filters.type !== 'all' ? filters.type : null;
    const statusFilter = filters.status && filters.status !== 'all' ? filters.status : null;

    const list = activeWorkspace.sources.filter((s) => {
      if (typeFilter && s.type !== typeFilter) return false;
      if (statusFilter && s.status !== statusFilter) return false;
      if (q) {
        const hay = `${s.title} ${s.origin} ${s.excerpt} ${s.integrityHash}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      const av = (a as Record<string, any>)[sortField];
      const bv = (b as Record<string, any>)[sortField];
      const cmp =
        sortField === 'receivedAt'
          ? Date.parse(String(av)) - Date.parse(String(bv))
          : String(av ?? '').localeCompare(String(bv ?? ''));
      return sortDir === 'ASC' ? cmp : -cmp;
    });
  }, [activeWorkspace.sources, filters, search, sortField, sortDir]);

  const handleSortChange = (field: string) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'ASC' ? 'DESC' : 'ASC'));
    } else {
      setSortField(field);
      setSortDir('ASC');
    }
  };

  const handleAddSource = (data: Record<string, any>) => {
    createSourceItem({
      title: String(data.title ?? ''),
      type: (data.type ?? 'note') as SourceType,
      origin: String(data.origin ?? 'Manual Source Import'),
      rawContent: String(data.rawContent ?? ''),
    });
    setAddOpen(false);
  };

  return (
    <div className="space-y-5 pb-8">
      <ManifestScreenHeader
        screen={screen}
        actions={
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[var(--craft-accent)] text-[var(--craft-accent-ink)] text-xs font-semibold hover:opacity-90 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Archive Source
          </button>
        }
      />

      <ManifestFilterBar
        manifest={SOURCES_MANIFEST}
        search={search}
        onSearchChange={setSearch}
        filters={filters}
        onFilterChange={(field, value) => setFilters((prev) => ({ ...prev, [field]: value }))}
        primaryFilterField="type"
      />

      {activeWorkspace.sources.length === 0 ? (
        <EmptyState
          title="No original sources archived yet."
          description="Compile captures from Inbox or archive a primary document, website, repository, or transcript here."
          actionLabel="Archive First Source"
          onAction={() => setAddOpen(true)}
        />
      ) : (
        <CollectionDataGrid<SourceItem>
          manifest={SOURCES_MANIFEST}
          records={filtered}
          sortField={sortField}
          sortDir={sortDir}
          onSortChange={handleSortChange}
          onSelectRow={(src) => openInspector({ kind: 'source', id: src.id })}
          emptyTitle="No sources match this filter."
          emptyDescription="Switch source type, status, or clear your search query."
          emptyActionLabel="Show All Sources"
          onEmptyAction={() => {
            setFilters({});
            setSearch('');
          }}
          renderCell={(field, src) => {
            if (field.name === 'origin') {
              const safeLink = getSafeHref(src.origin);
              if (safeLink) {
                return (
                  <a
                    href={safeLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--craft-text-muted)] hover:text-[var(--craft-accent)] max-w-[220px] truncate"
                  >
                    <span className="truncate">{src.origin}</span>
                    <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                  </a>
                );
              }
              return <span className="font-mono text-[11px]">{src.origin}</span>;
            }
            if (field.name === 'integrityHash') {
              return (
                <span className="inline-flex items-center gap-1 font-mono text-[11px]">
                  <ShieldCheck className="h-3 w-3 text-[var(--craft-lime)] shrink-0" aria-hidden="true" />
                  {src.integrityHash.slice(0, 16)}
                </span>
              );
            }
            return undefined;
          }}
          renderRowActions={(src) => (
            <button
              type="button"
              onClick={() => openInspector({ kind: 'source', id: src.id })}
              className="px-2.5 py-1 border border-[var(--craft-border-strong)] bg-[var(--craft-surface-raised)] text-[11px] font-medium text-[var(--craft-text)] hover:border-[var(--craft-accent)] cursor-pointer whitespace-nowrap"
            >
              Inspect Raw
            </button>
          )}
        />
      )}

      {/* Archive Source Modal powered by SOURCES_MANIFEST */}
      <Modal
        open={addOpen}
        title="Archive Original Source"
        subtitle="Store primary evidence verbatim with a deterministic content fingerprint."
        onClose={() => setAddOpen(false)}
      >
        <ManifestForm
          key={addOpen ? 'create-source-open' : 'create-source-closed'}
          manifest={SOURCES_MANIFEST}
          mode="create"
          submitLabel="Archive Source"
          onSubmit={handleAddSource}
          onCancel={() => setAddOpen(false)}
        />
      </Modal>
    </div>
  );
}
