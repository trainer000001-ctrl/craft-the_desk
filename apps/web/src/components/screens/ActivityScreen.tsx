import { useMemo, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { filterActivityEvents } from '@craft/core';
import type { ActivityEvent } from '@craft/types';
import { ACTIVITY_MANIFEST, getScreenManifest } from '@craft/manifest';
import {
  CollectionDataGrid,
  EmptyState,
  ManifestFilterBar,
  ManifestScreenHeader,
} from '@craft/ui';

export function ActivityScreen() {
  const { activeWorkspace, navigate } = useWorkspace();
  const screen = getScreenManifest('activity');

  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [daysWindow, setDaysWindow] = useState<number | 'all'>('all');
  const [sortDir, setSortDir] = useState<'ASC' | 'DESC'>('DESC');

  const actorType = (filters.actorType ?? 'all') as 'all' | 'human' | 'agent';
  const eventType = (filters.type ?? 'all') as ActivityEvent['type'] | 'all';

  const events = useMemo(() => {
    const filtered = filterActivityEvents(activeWorkspace.activity, {
      query,
      actorType,
      eventType,
      daysWindow,
    });
    return [...filtered].sort((a, b) => {
      const diff = Date.parse(a.timestamp) - Date.parse(b.timestamp);
      return sortDir === 'ASC' ? diff : -diff;
    });
  }, [activeWorkspace.activity, query, actorType, eventType, daysWindow, sortDir]);

  const openTarget = (ev: ActivityEvent) => {
    if (ev.targetType === 'knowledge') navigate('knowledge_detail', { knowledgeId: ev.targetId });
    else if (ev.targetType === 'project') navigate('projects', { projectId: ev.targetId });
    else if (ev.targetType === 'inbox') navigate('inbox', { inboxId: ev.targetId });
    else if (ev.targetType === 'agent') navigate('agents');
    else navigate('sources');
  };

  return (
    <div className="space-y-5 pb-8">
      <ManifestScreenHeader screen={screen} />

      <ManifestFilterBar
        manifest={ACTIVITY_MANIFEST}
        search={query}
        onSearchChange={setQuery}
        filters={filters}
        onFilterChange={(field, value) => setFilters((prev) => ({ ...prev, [field]: value }))}
        primaryFilterField="actorType"
        extraActions={
          <label className="inline-flex items-center gap-1.5 text-xs text-[var(--craft-text-secondary)]">
            <span className="font-mono text-[11px] text-[var(--craft-text-muted)]">Range:</span>
            <select
              aria-label="Filter by date range"
              value={String(daysWindow)}
              onChange={(e) =>
                setDaysWindow(e.target.value === 'all' ? 'all' : Number(e.target.value))
              }
              className="border border-[var(--craft-border)] bg-[var(--craft-surface)] px-2.5 py-1.5 text-xs text-[var(--craft-text)] focus:border-[var(--craft-accent)] focus:outline-none"
            >
              <option value="all">All time</option>
              <option value="1">Last 24 hours</option>
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
            </select>
          </label>
        }
      />

      {activeWorkspace.activity.length === 0 ? (
        <EmptyState
          title="No workspace activity yet."
          description="Capture a source, create a knowledge page, or record a project decision to start your audit ledger."
          actionLabel="Go to The Desk"
          onAction={() => navigate('desk')}
        />
      ) : (
        <CollectionDataGrid<ActivityEvent>
          manifest={ACTIVITY_MANIFEST}
          records={events}
          sortField="timestamp"
          sortDir={sortDir}
          onSortChange={() => setSortDir((prev) => (prev === 'ASC' ? 'DESC' : 'ASC'))}
          onSelectRow={openTarget}
          emptyTitle="No events match your active filters."
          emptyDescription="Broaden your date window, actor filter, or search term."
          emptyActionLabel="Reset Filters"
          onEmptyAction={() => {
            setQuery('');
            setFilters({});
            setDaysWindow('all');
          }}
          renderCell={(field, ev) => {
            if (field.name === 'actorName') {
              return (
                <span
                  className={
                    ev.actorType === 'agent'
                      ? 'text-[var(--craft-accent)] font-medium'
                      : 'text-[var(--craft-text)] font-medium'
                  }
                >
                  {ev.actorName}
                </span>
              );
            }
            return undefined;
          }}
          renderRowActions={(ev) => (
            <button
              type="button"
              onClick={() => openTarget(ev)}
              className="inline-flex items-center gap-1 px-2.5 py-1 border border-[var(--craft-border)] bg-[var(--craft-surface-raised)] hover:border-[var(--craft-accent)] font-mono text-[11px] text-[var(--craft-text)] shrink-0 cursor-pointer whitespace-nowrap"
            >
              Open
              <ArrowUpRight className="h-3 w-3 text-[var(--craft-accent)]" aria-hidden="true" />
            </button>
          )}
        />
      )}
    </div>
  );
}
