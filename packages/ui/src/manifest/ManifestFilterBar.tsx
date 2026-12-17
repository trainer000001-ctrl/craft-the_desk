import React from 'react';
import { Search, X } from 'lucide-react';
import {
  formatCategoryLabel,
  formatStatusLabel,
  type CollectionManifest,
  type FieldSpec,
} from '@craft/manifest';

export function ManifestFilterBar({
  manifest,
  search,
  onSearchChange,
  filters,
  onFilterChange,
  primaryFilterField,
  extraActions,
}: {
  manifest: CollectionManifest;
  search: string;
  onSearchChange: (value: string) => void;
  filters: Record<string, string>;
  onFilterChange: (fieldName: string, value: string) => void;
  primaryFilterField?: string;
  extraActions?: React.ReactNode;
}) {
  const filterableFields = manifest.fields.filter(
    (f): f is FieldSpec & { options: readonly string[] } =>
      Boolean(f.ui.filterable && f.options && f.options.length > 0)
  );

  const primaryField = primaryFilterField
    ? filterableFields.find((f) => f.name === primaryFilterField) ?? filterableFields[0]
    : filterableFields[0];

  const secondaryFields = filterableFields.filter((f) => f.name !== primaryField?.name);

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        {/* Search Input */}
        <div className="relative flex-1 max-w-md">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--craft-text-muted)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={`Search ${manifest.label.toLowerCase()}...`}
            aria-label={`Search ${manifest.label}`}
            className="w-full border border-[var(--craft-border)] bg-[var(--craft-surface)] py-2 pl-9 pr-8 text-xs text-[var(--craft-text)] placeholder:text-[var(--craft-text-muted)] focus:border-[var(--craft-accent)] focus:outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--craft-text-muted)] hover:text-[var(--craft-text)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Secondary enum filters + extra toolbar actions */}
        <div className="flex flex-wrap items-center gap-2">
          {secondaryFields.map((field) => (
            <label key={field.name} className="inline-flex items-center gap-1.5 text-xs text-[var(--craft-text-secondary)]">
              <span className="font-mono text-[11px] text-[var(--craft-text-muted)]">
                {field.ui.label}:
              </span>
              <select
                value={filters[field.name] ?? 'all'}
                onChange={(e) => onFilterChange(field.name, e.target.value)}
                aria-label={`Filter by ${field.ui.label}`}
                className="border border-[var(--craft-border)] bg-[var(--craft-surface)] px-2.5 py-1.5 text-xs text-[var(--craft-text)] focus:border-[var(--craft-accent)] focus:outline-none"
              >
                <option value="all">All</option>
                {field.options.map((opt) => (
                  <option key={opt} value={opt}>
                    {field.ui.widget === 'status' ? formatStatusLabel(opt) : formatCategoryLabel(opt)}
                  </option>
                ))}
              </select>
            </label>
          ))}
          {extraActions}
        </div>
      </div>

      {/* Primary Segmented Filter Tabs */}
      {primaryField && (
        <div
          role="tablist"
          aria-label={`Filter ${manifest.label} by ${primaryField.ui.label}`}
          className="flex flex-wrap items-center gap-1 border-b border-[var(--craft-border)] pb-2.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={(filters[primaryField.name] ?? 'all') === 'all'}
            onClick={() => onFilterChange(primaryField.name, 'all')}
            className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              (filters[primaryField.name] ?? 'all') === 'all'
                ? 'bg-[var(--craft-accent)] text-[var(--craft-accent-ink)]'
                : 'text-[var(--craft-text-secondary)] hover:bg-[var(--craft-surface-raised)] hover:text-[var(--craft-text)]'
            }`}
          >
            All {manifest.label}
          </button>
          {primaryField.options.map((opt) => {
            const active = filters[primaryField.name] === opt;
            const label =
              primaryField.ui.widget === 'status'
                ? formatStatusLabel(opt)
                : formatCategoryLabel(opt);
            return (
              <button
                key={opt}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onFilterChange(primaryField.name, opt)}
                className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--craft-accent)] text-[var(--craft-accent-ink)]'
                    : 'text-[var(--craft-text-secondary)] hover:bg-[var(--craft-surface-raised)] hover:text-[var(--craft-text)]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
