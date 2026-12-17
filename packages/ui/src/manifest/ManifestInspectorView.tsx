import React from 'react';
import { formatFieldValue, type CollectionManifest } from '@craft/manifest';

export function ManifestInspectorView({
  manifest,
  record,
  footer,
}: {
  manifest: CollectionManifest;
  record: Record<string, any>;
  footer?: React.ReactNode;
}) {
  const fields = manifest.fields.filter((f) => f.ui.showInInspector !== false);

  return (
    <div className="space-y-4">
      <div className="border-b border-[var(--craft-border)] pb-3">
        <p className="font-mono text-[11px] tracking-[0.12em] text-[var(--craft-text-muted)]">
          {manifest.name} · {String(record.id ?? '—')}
        </p>
        <h3 className="mt-1 font-display text-base font-semibold text-[var(--craft-text)]">
          {String(record[manifest.primaryField] ?? record.id ?? manifest.singularLabel)}
        </h3>
      </div>

      <dl className="divide-y divide-[var(--craft-border)] border border-[var(--craft-border)] bg-[var(--craft-surface)]">
        {fields.map((field) => {
          const val = record[field.name];
          const isJsonObj = field.type === 'json' && val && typeof val === 'object';
          return (
            <div key={field.name} className="px-3.5 py-2.5">
              <dt className="flex items-center justify-between gap-2 text-[11px] font-mono text-[var(--craft-text-muted)]">
                <span>{field.ui.label}</span>
                <span>{field.type}</span>
              </dt>
              <dd className="mt-1 text-xs text-[var(--craft-text)] break-words">
                {isJsonObj ? (
                  <pre className="max-h-36 overflow-auto border border-[var(--craft-border)] bg-[var(--craft-surface-raised)] p-2 font-mono text-[11px] text-[var(--craft-text-secondary)]">
                    {JSON.stringify(val, null, 2)}
                  </pre>
                ) : (
                  <span className={field.ui.monospace ? 'font-mono tabular-nums text-[11px]' : ''}>
                    {formatFieldValue(field, val)}
                  </span>
                )}
              </dd>
            </div>
          );
        })}
      </dl>

      {footer}
    </div>
  );
}
