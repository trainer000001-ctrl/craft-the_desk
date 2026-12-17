import type { IngestionStatus, KnowledgeCategory } from '@craft/types';
import type { FieldSpec } from './schema';

export function formatShortDate(iso: string): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

export function formatEditorialDate(date = new Date()): string {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

export function formatCategoryLabel(category: KnowledgeCategory | string): string {
  if (!category) return 'Unknown';
  return category.charAt(0).toUpperCase() + category.slice(1).replace(/_/g, ' ');
}

export function formatStatusLabel(status: IngestionStatus | string): string {
  switch (status) {
    case 'ready_for_review':
      return 'Ready for review';
    case 'needs_attention':
      return 'Needs attention';
    case 'waiting_for_review':
      return 'Waiting for review';
    case 'in_progress':
      return 'In progress';
    default:
      return status.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
  }
}

export function getSafeHref(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function formatFieldValue(field: FieldSpec, value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (field.type === 'boolean') return value ? 'Yes' : 'No';
  if (field.type === 'date' && typeof value === 'string') return formatShortDate(value);
  if (field.type === 'enum' && typeof value === 'string') {
    return field.ui.widget === 'status' ? formatStatusLabel(value) : formatCategoryLabel(value);
  }
  if (field.type === 'string_array' && Array.isArray(value)) {
    return value.length > 0 ? value.join(', ') : '—';
  }
  if (field.type === 'json') {
    if (Array.isArray(value)) return `${value.length} item${value.length === 1 ? '' : 's'}`;
    if (typeof value === 'object') return `${Object.keys(value as Record<string, unknown>).length} keys`;
    return String(value);
  }
  if (field.type === 'number' && typeof value === 'number') {
    return new Intl.NumberFormat('en-US').format(value);
  }
  return String(value);
}
