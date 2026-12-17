import type { CollectionManifest, FieldSpec } from './schema';

export interface ValidationResult {
  valid: boolean;
  data: Record<string, unknown>;
  errors: Record<string, string>;
}

const SAFE_RECORD_ID_RE = /^[a-zA-Z0-9_.:-]{1,96}$/;

export function isValidRecordId(id: unknown): id is string {
  return typeof id === 'string' && SAFE_RECORD_ID_RE.test(id);
}

function validateSingleField(field: FieldSpec, rawValue: unknown): { ok: true; value: unknown } | { ok: false; error: string } {
  if (rawValue === undefined || rawValue === null) {
    if (field.required && !field.nullable && field.defaultValue === undefined) {
      return { ok: false, error: `${field.ui.label} is required.` };
    }
    return { ok: true, value: rawValue === undefined ? field.defaultValue : null };
  }

  switch (field.type) {
    case 'string':
    case 'text':
    case 'markdown':
    case 'date':
    case 'relation': {
      if (typeof rawValue !== 'string') {
        return { ok: false, error: `${field.ui.label} must be text.` };
      }
      const cleaned = rawValue.replace(/\0/g, '');
      const trimmed = field.type === 'markdown' || field.type === 'text' ? cleaned : cleaned.trim();
      if (field.required && trimmed.trim().length === 0) {
        return { ok: false, error: `${field.ui.label} cannot be empty.` };
      }
      const cap = field.maxLength ?? (field.type === 'string' ? 500 : 30000);
      if (trimmed.length > cap) {
        return { ok: false, error: `${field.ui.label} exceeds maximum length (${cap}).` };
      }
      return { ok: true, value: trimmed };
    }
    case 'enum': {
      if (typeof rawValue !== 'string') {
        return { ok: false, error: `${field.ui.label} must be a valid option.` };
      }
      if (field.options && !field.options.includes(rawValue)) {
        return { ok: false, error: `${field.ui.label} must be one of: ${field.options.join(', ')}.` };
      }
      return { ok: true, value: rawValue };
    }
    case 'number': {
      const num = typeof rawValue === 'number' ? rawValue : Number(rawValue);
      if (!Number.isFinite(num)) {
        return { ok: false, error: `${field.ui.label} must be a valid number.` };
      }
      return { ok: true, value: num };
    }
    case 'boolean': {
      if (typeof rawValue !== 'boolean') {
        return { ok: false, error: `${field.ui.label} must be true or false.` };
      }
      return { ok: true, value: rawValue };
    }
    case 'string_array': {
      if (!Array.isArray(rawValue)) {
        return { ok: false, error: `${field.ui.label} must be a list of strings.` };
      }
      const sanitized = rawValue
        .filter((item): item is string => typeof item === 'string')
        .map((s) => s.replace(/\0/g, '').trim())
        .filter(Boolean)
        .slice(0, 100);
      return { ok: true, value: sanitized };
    }
    case 'json': {
      if (typeof rawValue === 'function' || typeof rawValue === 'symbol') {
        return { ok: false, error: `${field.ui.label} must be valid JSON data.` };
      }
      return { ok: true, value: rawValue };
    }
  }
}

export function validateCollectionRecord(
  manifest: CollectionManifest,
  input: unknown,
  mode: 'create' | 'update'
): ValidationResult {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return {
      valid: false,
      data: {},
      errors: { _root: 'Payload must be a JSON object.' },
    };
  }

  const record = input as Record<string, unknown>;
  const data: Record<string, unknown> = {};
  const errors: Record<string, string> = {};

  if (mode === 'create' && record.id !== undefined) {
    if (!isValidRecordId(record.id)) {
      errors.id = 'Record ID contains invalid characters.';
    } else {
      data.id = record.id;
    }
  }

  for (const field of manifest.fields) {
    const hasKey = Object.prototype.hasOwnProperty.call(record, field.name);

    if (mode === 'update' && !hasKey) {
      continue;
    }

    let rawValue = record[field.name];
    if (mode === 'create' && rawValue === undefined) {
      if (field.defaultValue !== undefined) {
        rawValue = structuredClone(field.defaultValue);
      } else if (field.type === 'date' && field.required) {
        rawValue = new Date().toISOString();
      }
    }

    const res = validateSingleField(field, rawValue);
    if ('error' in res) {
      errors[field.name] = res.error;
    } else if (res.value !== undefined) {
      data[field.name] = res.value;
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    data,
    errors,
  };
}

export const CUSTOM_COLLECTION_NAME_RE = /^[a-z][a-z0-9_]{1,40}$/;
export const CUSTOM_FIELD_NAME_RE = /^[a-zA-Z][a-zA-Z0-9_]{0,40}$/;
const RESERVED_FIELD_NAMES = new Set(['id', 'pk', 'workspaceId', 'itemId', 'sortOrder', 'createdAt', 'updatedAt']);
const ALLOWED_CUSTOM_FIELD_TYPES = new Set([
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
]);

export interface CustomCollectionInput {
  name: string;
  label: string;
  singularLabel?: string;
  description?: string;
  workspaceScoped?: boolean;
  rules?: Partial<CollectionManifest['rules']>;
  fields: Array<{
    name: string;
    label?: string;
    type: FieldSpec['type'];
    required?: boolean;
    options?: string[];
    relationCollection?: string;
    showInTable?: boolean;
    filterable?: boolean;
  }>;
}

export function buildValidatedCustomManifest(
  input: unknown,
  existingBuiltInNames: ReadonlySet<string>
): { ok: true; manifest: CollectionManifest } | { ok: false; error: string; fieldErrors: Record<string, string> } {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, error: 'Collection specification must be an object.', fieldErrors: {} };
  }
  const raw = input as Record<string, unknown>;
  const fieldErrors: Record<string, string> = {};

  const name = typeof raw.name === 'string' ? raw.name.trim().toLowerCase() : '';
  if (!CUSTOM_COLLECTION_NAME_RE.test(name) || name.startsWith('_')) {
    fieldErrors.name = 'Name must be 2–41 lowercase letters, numbers, or underscores and cannot start with "_".';
  } else if (existingBuiltInNames.has(name)) {
    fieldErrors.name = `Collection "${name}" conflicts with a built-in collection.`;
  }

  const label = typeof raw.label === 'string' ? raw.label.trim().slice(0, 80) : '';
  if (!label) {
    fieldErrors.label = 'Display label is required.';
  }

  const singularLabel =
    typeof raw.singularLabel === 'string' && raw.singularLabel.trim()
      ? raw.singularLabel.trim().slice(0, 80)
      : label.endsWith('s') && label.length > 2
        ? label.slice(0, -1)
        : label || 'Record';

  const description =
    typeof raw.description === 'string' && raw.description.trim()
      ? raw.description.trim().slice(0, 320)
      : `Custom runtime collection "${label || name}".`;

  const workspaceScoped = raw.workspaceScoped !== false;
  const rawFields = Array.isArray(raw.fields) ? raw.fields : [];
  if (rawFields.length === 0) {
    fieldErrors.fields = 'Define at least one custom field.';
  }

  const seenFields = new Set<string>();
  const compiledFields: FieldSpec[] = [];

  for (let i = 0; i < rawFields.length && i < 32; i += 1) {
    const f = rawFields[i] as Record<string, unknown>;
    const fName = typeof f?.name === 'string' ? f.name.trim() : '';
    const fType = typeof f?.type === 'string' ? f.type : '';
    if (!CUSTOM_FIELD_NAME_RE.test(fName)) {
      fieldErrors[`fields.${i}`] = `Field "${fName || i}" must be a valid identifier.`;
      continue;
    }
    if (RESERVED_FIELD_NAMES.has(fName)) {
      fieldErrors[`fields.${i}`] = `Field "${fName}" is reserved by the system.`;
      continue;
    }
    if (seenFields.has(fName)) {
      fieldErrors[`fields.${i}`] = `Duplicate field "${fName}".`;
      continue;
    }
    if (!ALLOWED_CUSTOM_FIELD_TYPES.has(fType)) {
      fieldErrors[`fields.${i}`] = `Unsupported field type "${fType}".`;
      continue;
    }
    seenFields.add(fName);

    const options =
      fType === 'enum' && Array.isArray(f.options)
        ? f.options
            .filter((o): o is string => typeof o === 'string')
            .map((o) => o.trim())
            .filter(Boolean)
            .slice(0, 30)
        : undefined;
    if (fType === 'enum' && (!options || options.length === 0)) {
      fieldErrors[`fields.${i}`] = `Enum field "${fName}" requires at least one option.`;
      continue;
    }

    const widgetMap: Record<string, FieldSpec['ui']['widget']> = {
      string: 'text',
      text: 'textarea',
      markdown: 'markdown',
      number: 'number',
      boolean: 'toggle',
      enum: 'select',
      date: 'date',
      relation: 'relation',
      string_array: 'tags',
      json: 'json',
    };

    compiledFields.push({
      name: fName,
      type: fType as FieldSpec['type'],
      required: Boolean(f.required),
      options,
      relationCollection:
        fType === 'relation' && typeof f.relationCollection === 'string' && f.relationCollection.trim()
          ? f.relationCollection.trim()
          : undefined,
      ui: {
        label: typeof f.label === 'string' && f.label.trim() ? f.label.trim().slice(0, 60) : fName,
        widget: widgetMap[fType] ?? 'text',
        showInTable: f.showInTable !== false && compiledFields.length < 5,
        showInInspector: true,
        filterable: Boolean(f.filterable || fType === 'enum'),
        sortable: fType === 'string' || fType === 'number' || fType === 'date',
        editable: true,
        creatable: true,
        monospace: fType === 'number' || fType === 'date' || fType === 'relation',
      },
    });
  }

  // Always include updatedAt timestamp for consistent sorting
  compiledFields.push({
    name: 'updatedAt',
    type: 'date',
    required: true,
    ui: {
      label: 'Updated',
      widget: 'date',
      showInTable: true,
      showInInspector: true,
      sortable: true,
      monospace: true,
    },
  });

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, error: 'Custom collection specification is invalid.', fieldErrors };
  }

  const rawRules = (raw.rules && typeof raw.rules === 'object' ? raw.rules : {}) as Record<string, unknown>;
  const validRule = (val: unknown, fallback: CollectionManifest['rules']['list']) => {
    const allowed = new Set(['public', 'viewer_read', 'workspace', 'editor_write', 'agent_propose', 'owner_only']);
    return typeof val === 'string' && allowed.has(val)
      ? (val as CollectionManifest['rules']['list'])
      : fallback;
  };

  const primaryField = compiledFields[0]?.name ?? 'updatedAt';
  const searchFields = compiledFields
    .filter((f) => f.type === 'string' || f.type === 'text' || f.type === 'markdown' || f.type === 'enum')
    .slice(0, 4)
    .map((f) => f.name);

  return {
    ok: true,
    manifest: {
      name,
      tableName: '_custom_records',
      entityName: `Custom_${name}`,
      label,
      singularLabel,
      kind: 'custom',
      isCustom: true,
      workspaceScoped,
      description,
      primaryField,
      defaultSortField: 'updatedAt',
      defaultSortDirection: 'DESC',
      searchFields: searchFields.length > 0 ? searchFields : [primaryField],
      rules: {
        list: validRule(rawRules.list, 'workspace'),
        view: validRule(rawRules.view, 'workspace'),
        create: validRule(rawRules.create, 'editor_write'),
        update: validRule(rawRules.update, 'editor_write'),
        delete: validRule(rawRules.delete, 'owner_only'),
      },
      fields: compiledFields,
    },
  };
}
