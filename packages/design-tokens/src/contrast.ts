import { semanticThemes, type CraftThemeMode } from './semantic';

/**
 * Pure WCAG 2.1 contrast calculation utilities & automated token audit.
 */

export interface ContrastAuditEntry {
  theme: CraftThemeMode;
  id: string;
  label: string;
  foregroundToken: string;
  backgroundToken: string;
  foregroundHex: string;
  backgroundHex: string;
  ratio: number;
  requiredRatio: number;
  level: 'AAA' | 'AA' | 'AA-Large' | 'FAIL';
  passes: boolean;
}

function parseHexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length !== 6) {
    throw new Error(`Expected 6-digit hex color, received "${hex}"`);
  }
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return [r, g, b];
}

function channelToLinear(channel255: number): number {
  const s = channel255 / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHexToRgb(hex);
  return (
    0.2126 * channelToLinear(r) +
    0.7152 * channelToLinear(g) +
    0.0722 * channelToLinear(b)
  );
}

export function contrastRatio(hexA: string, hexB: string): number {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

export function auditThemeContrast(theme: CraftThemeMode): ContrastAuditEntry[] {
  const t = semanticThemes[theme];

  const pairs: Array<{
    id: string;
    label: string;
    fgToken: string;
    bgToken: string;
    fg: string;
    bg: string;
    required: number;
  }> = [
    {
      id: 'primary-on-canvas',
      label: 'Primary text on primary canvas',
      fgToken: 'foreground-primary',
      bgToken: 'background-primary',
      fg: t.foregroundPrimary,
      bg: t.backgroundPrimary,
      required: 4.5,
    },
    {
      id: 'secondary-on-surface',
      label: 'Secondary text on secondary surface',
      fgToken: 'foreground-secondary',
      bgToken: 'background-secondary',
      fg: t.foregroundSecondary,
      bg: t.backgroundSecondary,
      required: 4.5,
    },
    {
      id: 'muted-on-elevated',
      label: 'Muted metadata on elevated surface',
      fgToken: 'foreground-muted',
      bgToken: 'background-elevated',
      fg: t.foregroundMuted,
      bg: t.backgroundElevated,
      required: 4.5,
    },
    {
      id: 'cta-label-on-accent',
      label: 'Primary CTA label on Signal Orange fill',
      fgToken: 'accent-primary-on-fill',
      bgToken: 'accent-primary',
      fg: t.accentPrimaryOnFill,
      bg: t.accentPrimary,
      required: 4.5,
    },
    {
      id: 'accent-text-on-surface',
      label: 'Accent link/text on secondary surface',
      fgToken: 'accent-primary',
      bgToken: 'background-secondary',
      fg: t.accentPrimary,
      bg: t.backgroundSecondary,
      required: 4.5,
    },
    {
      id: 'editorial-text-on-paper',
      label: 'Editorial spotlight ink on editorial surface',
      fgToken: 'foreground-editorial',
      bgToken: 'background-editorial',
      fg: t.foregroundEditorial,
      bg: t.backgroundEditorial,
      required: 4.5,
    },
    {
      id: 'success-on-surface',
      label: 'Status success label on secondary surface',
      fgToken: 'status-success',
      bgToken: 'background-secondary',
      fg: t.statusSuccess,
      bg: t.backgroundSecondary,
      required: 4.5,
    },
    {
      id: 'warning-on-surface',
      label: 'Status warning label on secondary surface',
      fgToken: 'status-warning',
      bgToken: 'background-secondary',
      fg: t.statusWarning,
      bg: t.backgroundSecondary,
      required: 4.5,
    },
    {
      id: 'danger-on-surface',
      label: 'Status danger label on secondary surface',
      fgToken: 'status-danger',
      bgToken: 'background-secondary',
      fg: t.statusDanger,
      bg: t.backgroundSecondary,
      required: 4.5,
    },
    {
      id: 'info-on-surface',
      label: 'Status information label on secondary surface',
      fgToken: 'status-information',
      bgToken: 'background-secondary',
      fg: t.statusInformation,
      bg: t.backgroundSecondary,
      required: 4.5,
    },
    {
      id: 'processing-on-surface',
      label: 'Status processing label on secondary surface',
      fgToken: 'status-processing',
      bgToken: 'background-secondary',
      fg: t.statusProcessing,
      bg: t.backgroundSecondary,
      required: 4.5,
    },
  ];

  return pairs.map((p) => {
    const ratio = contrastRatio(p.fg, p.bg);
    const level: ContrastAuditEntry['level'] =
      ratio >= 7 ? 'AAA' : ratio >= 4.5 ? 'AA' : ratio >= 3 ? 'AA-Large' : 'FAIL';
    return {
      theme,
      id: p.id,
      label: p.label,
      foregroundToken: p.fgToken,
      backgroundToken: p.bgToken,
      foregroundHex: p.fg,
      backgroundHex: p.bg,
      ratio,
      requiredRatio: p.required,
      level,
      passes: ratio >= p.required,
    };
  });
}

export function auditAllThemes(): ContrastAuditEntry[] {
  return [...auditThemeContrast('dark'), ...auditThemeContrast('light')];
}
