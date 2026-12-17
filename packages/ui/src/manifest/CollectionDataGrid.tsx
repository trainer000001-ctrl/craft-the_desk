import React from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import {
  formatFieldValue,
  type CollectionManifest,
  type FieldSpec,
} from '@craft/manifest';
import { EmptyState, LoadingSkeleton } from '../SystemPrimitives';

function semanticToneClass(value: unknown): string {
  const v = String(value ?? '').toLowerCase();
  if (['verified', 'active', 'completed', 'compiled', 'approved', 'domain'].includes(v)) {
    return 'text-[var(--craft-ok)]';
  }
  if (['needs_attention', 'waiting_for_review', 'review', 'pending', 'processing', 'system'].includes(v)) {
    return 'text-[var(--craft-warn)]';
  }
  if (['failed', 'contested', 'rejected', 'contradicts', 'contradiction_detected'].includes(v)) {
    return 'text-[var(--craft-danger)]';
  }
  return 'text-[var(--craft-text-secondary)]';
}

export function CollectionDataGrid<T extends Record<string, any>>({
  manifest,
  records,
  loading = false,
  selectedId,
  sortField,
  sortDir,
  onSortChange,
  onSelectRow,
  renderCell,
  renderRowActions,
  emptyTitle,
  emptyDescription,
  emptyActionLabel,
  onEmptyAction,
  showIdColumn = false,
}: {
  manifest: CollectionManifest;
  records: T[];
  loading?: boolean;
  selectedId?: string | null;
  sortField?: string;
  sortDir?: 'ASC' | 'DESC';
  onSortChange?: (field: string) => void;
  onSelectRow?: (record: T) => void;
  renderCell?: (field: FieldSpec, record: T) => React.ReactNode | undefined;
  renderRowActions?: (record: T) => React.ReactNode;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyActionLabel?: string;
  onEmptyAction?: () => void;
  showIdColumn?: boolean;
}) {
  const columns = manifest.fields.filter((f) => f.ui.showInTable);

  if (loading) {
    return <LoadingSkeleton rows={6} />;
  }

  if (records.length === 0) {
    return (
      <EmptyState
        title={emptyTitle ?? `No ${manifest.label.toLowerCase()} found`}
        description={
          emptyDescription ??
          `No matching records exist in the "${manifest.name}" collection yet.`
        }
        actionLabel={emptyActionLabel}
        onAction={onEmptyAction}
      />
    );
  }

  return (
    <div className="overflow-x-auto border border-[var(--craft-border)] bg-[var(--craft-surface)]">
      <table className="w-full border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-[var(--craft-border)] bg-[var(--craft-surface-raised)] text-[11px] font-mono text-[var(--craft-text-muted)]">
            {showIdColumn && (
              <th className="px-2.5 py-2 font-medium whitespace-nowrap">ID</th>
            )}
            {columns.map((field) => {
              const isSorted = sortField === field.name;
              const alignRight = field.ui.align === 'right';
              return (
                <th
                  key={field.name}
                  className={`px-2.5 py-2 font-medium whitespace-nowrap ${
                    alignRight ? 'text-right' : 'text-left'
                  }`}
                >
                  {field.ui.sortable && onSortChange ? (
                    <button
                      type="button"
                      onClick={() => onSortChange(field.name)}
                      className={`inline-flex items-center gap-1 hover:text-[var(--craft-text)] cursor-pointer ${
                        alignRight ? 'flex-row-reverse' : ''
                      }`}
                    >
                      <span>{field.ui.label}</span>
                      {isSorted &&
                        (sortDir === 'ASC' ? (
                          <ArrowUp className="h-3 w-3 text-[var(--craft-accent)]" aria-hidden="true" />
                        ) : (
                          <ArrowDown className="h-3 w-3 text-[var(--craft-accent)]" aria-hidden="true" />
                        ))}
                    </button>
                  ) : (
                    field.ui.label
                  )}
                </th>
              );
            })}
            {renderRowActions && (
              <th className="px-2.5 py-2 text-right font-medium whitespace-nowrap">Actions</th>
            )}
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--craft-border)]">
          {records.map((record) => {
            const rowId = String(record.id ?? '');
            const isSelected = Boolean(selectedId && selectedId === rowId);
            return (
              <tr
                key={rowId}
                onClick={onSelectRow ? () => onSelectRow(record) : undefined}
                className={`transition-colors ${
                  onSelectRow ? 'cursor-pointer' : ''
                } ${
                  isSelected
                    ? 'bg-[var(--craft-surface-soft)]'
                    : 'hover:bg-[var(--craft-surface-raised)]'
                }`}
              >
                {showIdColumn && (
                  <td
                    className="px-2.5 py-2 font-mono text-[11px] text-[var(--craft-text-muted)] max-w-[125px] truncate whitespace-nowrap"
                    title={rowId}
                  >
                    {rowId}
                  </td>
                )}
                {columns.map((field) => {
                  const custom = renderCell?.(field, record);
                  const raw = record[field.name];
                  const isPrimary = field.name === manifest.primaryField;
                  const alignRight = field.ui.align === 'right';
                  const mono = field.ui.monospace || field.type === 'number' || field.type === 'date';

                  return (
                    <td
                      key={field.name}
                      className={`px-2.5 py-2 align-middle ${
                        alignRight ? 'text-right' : 'text-left'
                      } ${mono ? 'font-mono tabular-nums text-[11px] whitespace-nowrap' : ''} ${
                        isPrimary
                          ? 'font-medium text-[var(--craft-text)] max-w-[210px] truncate'
                          : field.ui.widget === 'status'
                            ? `${semanticToneClass(raw)} font-mono text-[11px] whitespace-nowrap`
                            : 'text-[var(--craft-text-secondary)] max-w-[175px] truncate'
                      }`}
                      title={typeof raw === 'string' ? raw : undefined}
                    >
                      {custom !== undefined ? custom : formatFieldValue(field, raw)}
                    </td>
                  );
                })}
                {renderRowActions && (
                  <td
                    className="px-2.5 py-2 text-right whitespace-nowrap"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {renderRowActions(record)}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
