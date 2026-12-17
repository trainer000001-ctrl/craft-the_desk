import React, { useMemo, useState } from 'react';
import {
  formatCategoryLabel,
  formatStatusLabel,
  validateCollectionRecord,
  type CollectionManifest,
  type FieldSpec,
} from '@craft/manifest';

function buildInitialDraft(
  manifest: CollectionManifest,
  mode: 'create' | 'edit',
  initialValues?: Record<string, unknown>
): Record<string, any> {
  const draft: Record<string, any> = {};
  for (const field of manifest.fields) {
    const allowed = mode === 'create' ? field.ui.creatable : field.ui.editable;
    if (!allowed) continue;

    const existing = initialValues?.[field.name];
    if (existing !== undefined && existing !== null) {
      if (field.type === 'string_array' && Array.isArray(existing)) {
        draft[field.name] = existing.join(', ');
      } else if (field.type === 'json') {
        draft[field.name] = JSON.stringify(existing, null, 2);
      } else {
        draft[field.name] = existing;
      }
    } else if (field.defaultValue !== undefined) {
      if (field.type === 'string_array' && Array.isArray(field.defaultValue)) {
        draft[field.name] = field.defaultValue.join(', ');
      } else if (field.type === 'json') {
        draft[field.name] = JSON.stringify(field.defaultValue, null, 2);
      } else {
        draft[field.name] = field.defaultValue;
      }
    } else if (field.type === 'boolean') {
      draft[field.name] = false;
    } else if (field.type === 'enum' && field.options?.[0]) {
      draft[field.name] = field.options[0];
    } else {
      draft[field.name] = '';
    }
  }
  return draft;
}

export function ManifestForm({
  manifest,
  mode,
  initialValues,
  submitting = false,
  submitLabel,
  onSubmit,
  onCancel,
  fieldFilter,
}: {
  manifest: CollectionManifest;
  mode: 'create' | 'edit';
  initialValues?: Record<string, unknown>;
  submitting?: boolean;
  submitLabel?: string;
  onSubmit: (data: Record<string, any>) => void | Promise<void>;
  onCancel?: () => void;
  fieldFilter?: (field: FieldSpec) => boolean;
}) {
  const fields = useMemo(
    () =>
      manifest.fields.filter((f) => {
        const permitted = mode === 'create' ? Boolean(f.ui.creatable) : Boolean(f.ui.editable);
        if (!permitted) return false;
        return fieldFilter ? fieldFilter(f) : true;
      }),
    [manifest.fields, mode, fieldFilter]
  );

  const [draft, setDraft] = useState<Record<string, any>>(() =>
    buildInitialDraft(manifest, mode, initialValues)
  );
  const [errors, setErrors] = useState<Record<string, string>>({});

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized: Record<string, unknown> = {};
    const parseErrors: Record<string, string> = {};

    for (const field of fields) {
      const raw = draft[field.name];
      if (field.type === 'string_array') {
        normalized[field.name] = String(raw ?? '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
      } else if (field.type === 'number') {
        normalized[field.name] = raw === '' ? undefined : Number(raw);
      } else if (field.type === 'boolean') {
        normalized[field.name] = Boolean(raw);
      } else if (field.type === 'json') {
        try {
          normalized[field.name] = raw ? JSON.parse(String(raw)) : {};
        } catch {
          parseErrors[field.name] = `${field.ui.label} must be valid JSON.`;
        }
      } else {
        normalized[field.name] = raw;
      }
    }

    if (Object.keys(parseErrors).length > 0) {
      setErrors(parseErrors);
      return;
    }

    // Auto-derive slug if collection requires slug and user isn't shown a manual slug input
    if (
      mode === 'create' &&
      manifest.fields.some((f) => f.name === 'slug') &&
      !normalized.slug &&
      typeof normalized.title === 'string'
    ) {
      normalized.slug = normalized.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || `item-${Date.now()}`;
    }

    if (
      mode === 'create' &&
      manifest.name === 'sources' &&
      typeof normalized.rawContent === 'string'
    ) {
      if (!normalized.excerpt) {
        normalized.excerpt = normalized.rawContent.trim().slice(0, 180) || 'Verbatim source record.';
      }
      if (!normalized.integrityHash) {
        normalized.integrityHash = `sha256:${Date.now().toString(16)}`;
      }
    }

    const validation = validateCollectionRecord(manifest, normalized, mode === 'create' ? 'create' : 'update');
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});
    await onSubmit(validation.data);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {fields.map((field) => {
        const value = draft[field.name];
        const err = errors[field.name];

        return (
          <div key={field.name} className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor={`mf-${manifest.name}-${field.name}`}
                className="block text-xs font-medium text-[var(--craft-text)]"
              >
                {field.ui.label}
                {field.required && (
                  <span className="ml-1 text-[var(--craft-accent)]" aria-hidden="true">
                    *
                  </span>
                )}
              </label>
              <span className="font-mono text-[10px] text-[var(--craft-text-muted)]">
                {field.type}
              </span>
            </div>

            {field.type === 'enum' && field.options ? (
              <select
                id={`mf-${manifest.name}-${field.name}`}
                value={String(value ?? field.options[0])}
                onChange={(e) => setDraft((prev) => ({ ...prev, [field.name]: e.target.value }))}
                className="w-full border border-[var(--craft-border)] bg-[var(--craft-surface-raised)] px-3 py-2 text-xs text-[var(--craft-text)] focus:border-[var(--craft-accent)] focus:outline-none"
              >
                {field.options.map((opt) => (
                  <option key={opt} value={opt}>
                    {field.ui.widget === 'status' ? formatStatusLabel(opt) : formatCategoryLabel(opt)}
                  </option>
                ))}
              </select>
            ) : field.type === 'boolean' ? (
              <label className="inline-flex items-center gap-2 text-xs text-[var(--craft-text-secondary)] cursor-pointer">
                <input
                  id={`mf-${manifest.name}-${field.name}`}
                  type="checkbox"
                  checked={Boolean(value)}
                  onChange={(e) => setDraft((prev) => ({ ...prev, [field.name]: e.target.checked }))}
                  className="h-4 w-4 accent-[var(--craft-accent)]"
                />
                <span>{Boolean(value) ? 'Enabled' : 'Disabled'}</span>
              </label>
            ) : field.ui.widget === 'textarea' || field.ui.widget === 'markdown' || field.type === 'json' ? (
              <textarea
                id={`mf-${manifest.name}-${field.name}`}
                rows={field.ui.widget === 'markdown' || field.type === 'json' ? 5 : 3}
                value={String(value ?? '')}
                placeholder={field.ui.placeholder}
                onChange={(e) => setDraft((prev) => ({ ...prev, [field.name]: e.target.value }))}
                className={`w-full border border-[var(--craft-border)] bg-[var(--craft-surface-raised)] px-3 py-2 text-xs text-[var(--craft-text)] placeholder:text-[var(--craft-text-muted)] focus:border-[var(--craft-accent)] focus:outline-none ${
                  field.ui.widget === 'markdown' || field.type === 'json' ? 'font-mono' : ''
                }`}
              />
            ) : (
              <input
                id={`mf-${manifest.name}-${field.name}`}
                type={field.type === 'number' ? 'number' : 'text'}
                value={String(value ?? '')}
                placeholder={field.ui.placeholder}
                onChange={(e) => setDraft((prev) => ({ ...prev, [field.name]: e.target.value }))}
                className={`w-full border border-[var(--craft-border)] bg-[var(--craft-surface-raised)] px-3 py-2 text-xs text-[var(--craft-text)] placeholder:text-[var(--craft-text-muted)] focus:border-[var(--craft-accent)] focus:outline-none ${
                  field.ui.monospace ? 'font-mono' : ''
                }`}
              />
            )}

            {err && (
              <p role="alert" className="text-[11px] text-[var(--craft-danger)]">
                {err}
              </p>
            )}
          </div>
        );
      })}

      {errors._root && (
        <p role="alert" className="text-xs text-[var(--craft-danger)]">
          {errors._root}
        </p>
      )}

      <div className="flex items-center justify-end gap-2.5 border-t border-[var(--craft-border)] pt-4">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-xs font-medium border border-[var(--craft-border-strong)] text-[var(--craft-text)] hover:bg-[var(--craft-surface-raised)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="px-4 py-2 text-xs font-medium bg-[var(--craft-accent)] text-[var(--craft-accent-ink)] hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {submitting
            ? 'Saving...'
            : submitLabel ?? (mode === 'create' ? `Create ${manifest.singularLabel}` : 'Save Changes')}
        </button>
      </div>
    </form>
  );
}
