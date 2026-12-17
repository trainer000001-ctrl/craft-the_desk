import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  COLLECTION_POLICY_RULES,
  type CollectionAccessRules,
  type CollectionManifest,
  type FieldType,
} from '@craft/manifest';

export interface CustomFieldDraft {
  name: string;
  label: string;
  type: FieldType;
  required: boolean;
  optionsText: string;
  relationCollection: string;
  showInTable: boolean;
}

export interface CustomCollectionBuilderPayload {
  name: string;
  label: string;
  description: string;
  workspaceScoped: boolean;
  rules: CollectionAccessRules;
  fields: Array<{
    name: string;
    label: string;
    type: FieldType;
    required: boolean;
    options?: string[];
    relationCollection?: string;
    showInTable: boolean;
    filterable: boolean;
  }>;
}

export interface CustomCollectionBuilderProps {
  mode: 'create' | 'edit';
  initialManifest?: CollectionManifest;
  availableRelationCollections: string[];
  submitting?: boolean;
  onSubmit: (payload: CustomCollectionBuilderPayload) => Promise<void> | void;
  onCancel: () => void;
}

const FIELD_TYPES: FieldType[] = [
  'string',
  'text',
  'markdown',
  'number',
  'boolean',
  'enum',
  'date',
  'relation',
  'string_array',
  'json',
];

const EDITABLE_POLICY_RULES = COLLECTION_POLICY_RULES.filter((r) => r !== 'system_only');

function initialFieldsFromManifest(manifest?: CollectionManifest): CustomFieldDraft[] {
  if (!manifest) {
    return [
      {
        name: 'title',
        label: 'Title',
        type: 'string',
        required: true,
        optionsText: '',
        relationCollection: 'knowledge',
        showInTable: true,
      },
      {
        name: 'status',
        label: 'Status',
        type: 'enum',
        required: true,
        optionsText: 'draft, active, archived',
        relationCollection: 'knowledge',
        showInTable: true,
      },
    ];
  }
  return manifest.fields
    .filter((f) => f.name !== 'updatedAt')
    .map((f) => ({
      name: f.name,
      label: f.ui.label,
      type: f.type,
      required: Boolean(f.required),
      optionsText: (f.options ?? []).join(', '),
      relationCollection: f.relationCollection ?? 'knowledge',
      showInTable: f.ui.showInTable !== false,
    }));
}

export function CustomCollectionBuilder({
  mode,
  initialManifest,
  availableRelationCollections,
  submitting = false,
  onSubmit,
  onCancel,
}: CustomCollectionBuilderProps) {
  const [name, setName] = useState(initialManifest?.name ?? '');
  const [label, setLabel] = useState(initialManifest?.label ?? '');
  const [description, setDescription] = useState(initialManifest?.description ?? '');
  const [workspaceScoped, setWorkspaceScoped] = useState(initialManifest?.workspaceScoped ?? true);
  const [rules, setRules] = useState<CollectionAccessRules>(
    initialManifest?.rules ?? {
      list: 'workspace',
      view: 'workspace',
      create: 'editor_write',
      update: 'editor_write',
      delete: 'owner_only',
    }
  );
  const [fields, setFields] = useState<CustomFieldDraft[]>(() =>
    initialFieldsFromManifest(initialManifest)
  );
  const [localError, setLocalError] = useState<string | null>(null);

  const handleAddField = () => {
    setFields((prev) => [
      ...prev,
      {
        name: `field_${prev.length + 1}`,
        label: `Field ${prev.length + 1}`,
        type: 'string',
        required: false,
        optionsText: '',
        relationCollection: availableRelationCollections[0] ?? 'knowledge',
        showInTable: prev.length < 4,
      },
    ]);
  };

  const handleUpdateField = (index: number, patch: Partial<CustomFieldDraft>) => {
    setFields((prev) => prev.map((f, i) => (i === index ? { ...f, ...patch } : f)));
  };

  const handleRemoveField = (index: number) => {
    setFields((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    const cleanName = name.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
    if (!/^[a-z][a-z0-9_]{1,40}$/.test(cleanName)) {
      setLocalError('Slug must start with a lowercase letter and contain 2-41 letters, numbers, or underscores.');
      return;
    }
    if (!label.trim()) {
      setLocalError('Display label is required.');
      return;
    }
    if (fields.length === 0) {
      setLocalError('Add at least one custom field.');
      return;
    }

    await onSubmit({
      name: cleanName,
      label: label.trim(),
      description: description.trim() || `Custom collection "${label.trim()}".`,
      workspaceScoped,
      rules,
      fields: fields.map((f) => ({
        name: f.name.trim(),
        label: f.label.trim() || f.name.trim(),
        type: f.type,
        required: f.required,
        options:
          f.type === 'enum'
            ? f.optionsText
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean)
            : undefined,
        relationCollection: f.type === 'relation' ? f.relationCollection : undefined,
        showInTable: f.showInTable,
        filterable: f.type === 'enum',
      })),
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {localError && (
        <div className="border border-[var(--craft-danger)] bg-[var(--craft-danger)]/10 px-3 py-2 text-xs text-[var(--craft-danger)]">
          {localError}
        </div>
      )}

      {/* Collection Identity */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block font-mono text-[10px] tracking-[0.1em] text-[var(--craft-text-muted)] uppercase mb-1">
            Collection Slug *
          </label>
          <input
            type="text"
            value={name}
            disabled={mode === 'edit'}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. experiment_logs"
            className="w-full border border-[var(--craft-border-strong)] bg-[var(--craft-bg)] px-2.5 py-2 font-mono text-xs text-[var(--craft-text)] disabled:opacity-60"
          />
        </div>
        <div>
          <label className="block font-mono text-[10px] tracking-[0.1em] text-[var(--craft-text-muted)] uppercase mb-1">
            Display Label *
          </label>
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="e.g. Experiment Logs"
            className="w-full border border-[var(--craft-border-strong)] bg-[var(--craft-bg)] px-2.5 py-2 text-xs text-[var(--craft-text)]"
          />
        </div>
      </div>

      <div>
        <label className="block font-mono text-[10px] tracking-[0.1em] text-[var(--craft-text-muted)] uppercase mb-1">
          Description
        </label>
        <input
          type="text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="What records live in this runtime collection?"
          className="w-full border border-[var(--craft-border)] bg-[var(--craft-bg)] px-2.5 py-2 text-xs text-[var(--craft-text)]"
        />
      </div>

      <label className="inline-flex items-center gap-2 text-xs text-[var(--craft-text)] cursor-pointer">
        <input
          type="checkbox"
          checked={workspaceScoped}
          onChange={(e) => setWorkspaceScoped(e.target.checked)}
          className="accent-[var(--craft-accent)]"
        />
        Isolate records per active workspace
      </label>

      {/* Dynamic Field Composer */}
      <div className="space-y-2 border-t border-[var(--craft-border)] pt-3">
        <div className="flex items-center justify-between">
          <p className="font-mono text-[10px] tracking-[0.12em] text-[var(--craft-text-muted)]">
            SCHEMA FIELDS ({fields.length})
          </p>
          <button
            type="button"
            onClick={handleAddField}
            className="inline-flex items-center gap-1 border border-[var(--craft-border-strong)] px-2.5 py-1 text-[11px] font-medium text-[var(--craft-text)] hover:border-[var(--craft-accent)] cursor-pointer"
          >
            <Plus className="h-3 w-3" aria-hidden="true" />
            Add Field
          </button>
        </div>

        <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
          {fields.map((field, idx) => (
            <div
              key={idx}
              className="border border-[var(--craft-border)] bg-[var(--craft-bg)] p-2.5 space-y-2"
            >
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                <input
                  type="text"
                  value={field.name}
                  onChange={(e) => handleUpdateField(idx, { name: e.target.value })}
                  placeholder="fieldName"
                  aria-label={`Field ${idx + 1} name`}
                  className="sm:col-span-3 border border-[var(--craft-border)] bg-[var(--craft-surface)] px-2 py-1.5 font-mono text-[11px] text-[var(--craft-text)]"
                />
                <input
                  type="text"
                  value={field.label}
                  onChange={(e) => handleUpdateField(idx, { label: e.target.value })}
                  placeholder="Label"
                  aria-label={`Field ${idx + 1} label`}
                  className="sm:col-span-3 border border-[var(--craft-border)] bg-[var(--craft-surface)] px-2 py-1.5 text-[11px] text-[var(--craft-text)]"
                />
                <select
                  value={field.type}
                  onChange={(e) => handleUpdateField(idx, { type: e.target.value as FieldType })}
                  aria-label={`Field ${idx + 1} type`}
                  className="sm:col-span-3 border border-[var(--craft-border)] bg-[var(--craft-surface)] px-2 py-1.5 font-mono text-[11px] text-[var(--craft-text)]"
                >
                  {FIELD_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <div className="sm:col-span-3 flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-1 text-[11px] text-[var(--craft-text-secondary)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={field.required}
                      onChange={(e) => handleUpdateField(idx, { required: e.target.checked })}
                      className="accent-[var(--craft-accent)]"
                    />
                    Req
                  </label>
                  <button
                    type="button"
                    disabled={fields.length <= 1}
                    onClick={() => handleRemoveField(idx)}
                    aria-label={`Remove field ${field.name}`}
                    className="p-1 text-[var(--craft-text-muted)] hover:text-[var(--craft-danger)] disabled:opacity-40 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {field.type === 'enum' && (
                <input
                  type="text"
                  value={field.optionsText}
                  onChange={(e) => handleUpdateField(idx, { optionsText: e.target.value })}
                  placeholder="Enum options (comma-separated: draft, verified, archived)"
                  className="w-full border border-[var(--craft-border)] bg-[var(--craft-surface)] px-2 py-1 font-mono text-[11px] text-[var(--craft-text)]"
                />
              )}

              {field.type === 'relation' && (
                <select
                  value={field.relationCollection}
                  onChange={(e) => handleUpdateField(idx, { relationCollection: e.target.value })}
                  className="w-full border border-[var(--craft-border)] bg-[var(--craft-surface)] px-2 py-1 font-mono text-[11px] text-[var(--craft-text)]"
                >
                  {availableRelationCollections.map((col) => (
                    <option key={col} value={col}>
                      Relation target -&gt; {col}
                    </option>
                  ))}
                </select>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Policy Rules */}
      <div className="space-y-2 border-t border-[var(--craft-border)] pt-3">
        <p className="font-mono text-[10px] tracking-[0.12em] text-[var(--craft-text-muted)]">
          DECLARATIVE ACCESS POLICIES
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {(['list', 'view', 'create', 'update', 'delete'] as const).map((op) => (
            <div key={op}>
              <label className="block font-mono text-[10px] text-[var(--craft-text-muted)] uppercase mb-1">
                {op}
              </label>
              <select
                value={rules[op]}
                onChange={(e) =>
                  setRules((prev) => ({
                    ...prev,
                    [op]: e.target.value as CollectionAccessRules[typeof op],
                  }))
                }
                className="w-full border border-[var(--craft-border)] bg-[var(--craft-bg)] px-2 py-1.5 font-mono text-[11px] text-[var(--craft-text)]"
              >
                {EDITABLE_POLICY_RULES.map((rule) => (
                  <option key={rule} value={rule}>
                    {rule}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center justify-end gap-2 border-t border-[var(--craft-border)] pt-3">
        <button
          type="button"
          onClick={onCancel}
          className="border border-[var(--craft-border-strong)] px-3.5 py-2 text-xs text-[var(--craft-text-secondary)] hover:text-[var(--craft-text)] cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="bg-[var(--craft-accent)] px-4 py-2 text-xs font-semibold text-[var(--craft-accent-ink)] hover:opacity-90 disabled:opacity-60 cursor-pointer"
        >
          {submitting
            ? 'Saving Schema...'
            : mode === 'create'
              ? 'Create Collection'
              : 'Save Schema Changes'}
        </button>
      </div>
    </form>
  );
}
