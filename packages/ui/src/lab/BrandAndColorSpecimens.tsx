import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import {
  CraftMark,
  CraftSectionHeader,
  CraftSignalStripes,
} from '../CraftMark';
import { primitiveColors, semanticThemes, useCraftTheme } from '@craft/design-tokens';

const CORE_PRIMITIVE_SWATCHES: Array<{
  token: string;
  label: string;
  hex: string;
  role: string;
}> = [
  { token: '--primitive-ink-950', label: 'Ink', hex: primitiveColors.ink950, role: 'Dark primary canvas' },
  { token: '--primitive-ink-900', label: 'Surface', hex: primitiveColors.ink900, role: 'Dark base panels' },
  { token: '--primitive-ink-800', label: 'Surface Raised', hex: primitiveColors.ink800, role: 'Elevated workbench' },
  { token: '--primitive-ink-700', label: 'Surface Soft', hex: primitiveColors.ink700, role: 'Overlays & hover' },
  { token: '--primitive-paper-200', label: 'Paper', hex: primitiveColors.paper200, role: 'Light canvas / editorial' },
  { token: '--primitive-cream', label: 'Text Primary', hex: '#F3F0E8', role: 'Warm ink headline' },
  { token: '--primitive-ink-300', label: 'Text Secondary', hex: primitiveColors.ink300, role: 'Body copy on dark' },
  { token: '--primitive-ink-350', label: 'Text Muted (AA)', hex: primitiveColors.ink350, role: 'Refined >= 4.5:1' },
  { token: '--primitive-ink-600', label: 'Border', hex: primitiveColors.ink600, role: 'Hairline divider' },
  { token: '--primitive-ink-500', label: 'Border Strong', hex: primitiveColors.ink500, role: 'Structural boundary' },
  { token: '--primitive-orange-500', label: 'Signal Orange', hex: primitiveColors.orange500, role: 'Primary accent (dark)' },
  { token: '--primitive-orange-700', label: 'Signal Burnt', hex: primitiveColors.orange700, role: 'Primary accent (light AA)' },
  { token: '--primitive-lime-400', label: 'Acid Lime', hex: primitiveColors.lime400, role: 'Positive / live (dark)' },
  { token: '--primitive-lime-700', label: 'Workshop Olive', hex: primitiveColors.lime700, role: 'Positive / live (light AA)' },
];

export function BrandAndColorSpecimens() {
  const { theme, setTheme, tokens } = useCraftTheme();
  const [copiedHex, setCopiedHex] = useState<string | null>(null);

  const copyToken = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      // Clipboard may be unavailable in restricted headless contexts
    }
    setCopiedHex(value);
    window.setTimeout(() => setCopiedHex(null), 1400);
  };

  const semanticGroups: Array<{
    group: string;
    items: Array<{ cssVar: string; value: string; usage: string }>;
  }> = [
    {
      group: 'Backgrounds',
      items: [
        { cssVar: '--background-primary', value: tokens.backgroundPrimary, usage: 'Main canvas' },
        { cssVar: '--background-secondary', value: tokens.backgroundSecondary, usage: 'Primary panels' },
        { cssVar: '--background-elevated', value: tokens.backgroundElevated, usage: 'Raised controls' },
        { cssVar: '--background-overlay', value: tokens.backgroundOverlay, usage: 'Popovers & hover' },
      ],
    },
    {
      group: 'Foregrounds',
      items: [
        { cssVar: '--foreground-primary', value: tokens.foregroundPrimary, usage: 'Headlines & primary copy' },
        { cssVar: '--foreground-secondary', value: tokens.foregroundSecondary, usage: 'Supporting prose' },
        { cssVar: '--foreground-muted', value: tokens.foregroundMuted, usage: 'Metadata & timestamps' },
        { cssVar: '--foreground-inverted', value: tokens.foregroundInverted, usage: 'Inverted ink' },
      ],
    },
    {
      group: 'Accents & Borders',
      items: [
        { cssVar: '--accent-primary', value: tokens.accentPrimary, usage: 'Primary CTA & active state' },
        { cssVar: '--accent-primary-hover', value: tokens.accentPrimaryHover, usage: 'Accent hover state' },
        { cssVar: '--accent-secondary', value: tokens.accentSecondary, usage: 'Live / positive highlight' },
        { cssVar: '--border-default', value: tokens.borderDefault, usage: 'Default 1px structural line' },
        { cssVar: '--border-strong', value: tokens.borderStrong, usage: 'Interactive boundary' },
        { cssVar: '--border-focus', value: tokens.borderFocus, usage: '2px keyboard focus ring' },
      ],
    },
    {
      group: 'States & Interactive',
      items: [
        { cssVar: '--status-success', value: tokens.statusSuccess, usage: 'Verified / live' },
        { cssVar: '--status-warning', value: tokens.statusWarning, usage: 'Review / overlap' },
        { cssVar: '--status-danger', value: tokens.statusDanger, usage: 'Failed / contradiction' },
        { cssVar: '--status-information', value: tokens.statusInformation, usage: 'System note' },
        { cssVar: '--status-neutral', value: tokens.statusNeutral, usage: 'Idle / archived' },
        { cssVar: '--status-processing', value: tokens.statusProcessing, usage: 'Agent indexing' },
      ],
    },
  ];

  return (
    <div className="space-y-12">
      {/* 01. BRAND IDENTITY & GRAPHIC MOTIFS */}
      <section id="section-brand" className="space-y-5 scroll-mt-20">
        <CraftSectionHeader
          index="01"
          kicker="Brand Identity & Graphic Language"
          title="Modular Mark, Wordmark & Industrial Motifs"
          description="An angular interlocking geometric C-chassis communicates construction, connection, and persistent memory—never generic brains, lightbulbs, or AI sparkles."
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Primary Lockup Specimen */}
          <div className="lg:col-span-5 border border-[var(--border-default)] bg-[var(--background-secondary)] p-6 flex flex-col justify-between gap-6">
            <div className="flex items-center justify-between font-mono text-[11px] text-[var(--foreground-muted)]">
              <span>PRIMARY LOCKUP</span>
              <span>GEOMETRIC C + BRICOLAGE BOLD</span>
            </div>
            <div className="py-6 flex items-center justify-center border border-[var(--border-subtle)] bg-[var(--background-primary)] craft-grid-bg">
              <CraftMark variant="lockup" size={44} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--foreground-secondary)]">
              <span>THE UNIVERSAL WORKSPACE BRAIN</span>
              <span className="font-mono text-[11px] text-[var(--accent-primary)]">
                THINK. CONNECT. CREATE. REMEMBER.
              </span>
            </div>
          </div>

          {/* Brand Variants Matrix */}
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="border border-[var(--border-default)] bg-[var(--background-secondary)] p-4 flex flex-col justify-between gap-4">
              <span className="font-mono text-[11px] text-[var(--foreground-muted)]">
                COMPACT SYMBOL & MONOCHROME
              </span>
              <div className="flex items-center gap-6 py-2">
                <CraftMark variant="symbol" size={36} />
                <div className="h-8 w-px bg-[var(--border-default)]" />
                <CraftMark variant="monochrome" size={28} />
              </div>
              <p className="text-xs text-[var(--foreground-secondary)]">
                Collapsed rails, stamped headers, and single-ink print specs.
              </p>
            </div>

            <div className="border border-[var(--border-default)] bg-[var(--background-secondary)] p-4 flex flex-col justify-between gap-4">
              <span className="font-mono text-[11px] text-[var(--foreground-muted)]">
                APP ICON & FAVICON TREATMENTS
              </span>
              <div className="flex items-end gap-5 py-2">
                <div className="flex flex-col items-center gap-1.5">
                  <CraftMark variant="app-icon" size={52} />
                  <span className="font-mono text-[10px] text-[var(--foreground-muted)]">52px App</span>
                </div>
                <div className="flex flex-col items-center gap-1.5">
                  <CraftMark variant="favicon" size={32} />
                  <span className="font-mono text-[10px] text-[var(--foreground-muted)]">32px Tab</span>
                </div>
                <div className="flex flex-col items-center gap-1.5">
                  <CraftMark variant="favicon" size={18} />
                  <span className="font-mono text-[10px] text-[var(--foreground-muted)]">18px Min</span>
                </div>
              </div>
              <p className="text-xs text-[var(--foreground-secondary)]">
                Crisp pixel-snapped silhouette legible down to 16×16 browser tabs.
              </p>
            </div>

            {/* Graphic Motifs & Optional Textures */}
            <div className="sm:col-span-2 border border-[var(--border-default)] bg-[var(--background-secondary)] p-4 space-y-3">
              <div className="flex items-center justify-between font-mono text-[11px] text-[var(--foreground-muted)]">
                <span>REUSABLE GRAPHIC MOTIFS & SURFACE TEXTURES</span>
                <span>CONTROLLED RIOT PUNCTUATION</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="border border-[var(--border-default)] bg-[var(--background-primary)] p-3 space-y-2">
                  <CraftSignalStripes width={120} height={16} />
                  <p className="font-mono text-[10px] text-[var(--foreground-muted)]">
                    .craft-signal-stripes
                  </p>
                  <p className="text-xs text-[var(--foreground-secondary)]">
                    45° Signal Orange industrial anchor bars.
                  </p>
                </div>
                <div className="border border-[var(--border-default)] bg-[var(--background-primary)] craft-grid-bg p-3 space-y-2">
                  <div className="h-4 flex items-center font-mono text-[10px] text-[var(--accent-primary)]">
                    32×32 GRID
                  </div>
                  <p className="font-mono text-[10px] text-[var(--foreground-muted)]">
                    .craft-grid-bg
                  </p>
                  <p className="text-xs text-[var(--foreground-secondary)]">
                    Technical drafting grid for spatial canvas areas.
                  </p>
                </div>
                <div className="border border-[var(--border-default)] bg-[var(--background-primary)] craft-dot-matrix p-3 space-y-2">
                  <div className="h-4 flex items-center font-mono text-[10px] text-[var(--foreground-primary)]">
                    16px MATRIX
                  </div>
                  <p className="font-mono text-[10px] text-[var(--foreground-muted)]">
                    .craft-dot-matrix
                  </p>
                  <p className="text-xs text-[var(--foreground-secondary)]">
                    Restrained blueprint texture for diagram frames.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 02. COLOR ARCHITECTURE */}
      <section id="section-color" className="space-y-5 scroll-mt-20">
        <CraftSectionHeader
          index="02"
          kicker="Color System"
          title="Layer A Primitives & Layer B Semantic Architecture"
          description="Warm industrial neutrals paired with Signal Orange primary accents and restrained Acid Lime live states. Click any swatch to copy its token value."
        />

        {/* 60 / 30 / 10 Visual Proportion Bar */}
        <div className="border border-[var(--border-default)] bg-[var(--background-secondary)] p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[var(--foreground-muted)]">
            <span>60 / 30 / 10 COLOR BUDGET DISCIPLINE</span>
            <span>NO RAINBOW STATUS SYSTEMS · NO DECORATIVE GRADIENTS</span>
          </div>
          <div className="flex h-7 w-full overflow-hidden border border-[var(--border-strong)]">
            <div
              className="w-[60%] bg-[var(--background-primary)] flex items-center px-3 font-mono text-[10px] text-[var(--foreground-secondary)]"
            >
              60% Neutral Canvas
            </div>
            <div
              className="w-[30%] bg-[var(--background-elevated)] border-x border-[var(--border-default)] flex items-center px-3 font-mono text-[10px] text-[var(--foreground-primary)]"
            >
              30% Surfaces & Rules
            </div>
            <div
              className="w-[7%] bg-[var(--accent-primary)] flex items-center justify-center font-mono text-[10px] font-semibold text-[var(--accent-primary-on-fill)]"
            >
              7%
            </div>
            <div
              className="w-[3%] bg-[var(--accent-secondary)]"
              title="3% Acid Lime reserved for positive/live states"
            />
          </div>
        </div>

        {/* Layer A Core Primitives */}
        <div className="space-y-2.5">
          <h3 className="font-mono text-[11px] font-semibold tracking-[0.14em] uppercase text-[var(--foreground-muted)]">
            Layer A — Core Primitives ({CORE_PRIMITIVE_SWATCHES.length})
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
            {CORE_PRIMITIVE_SWATCHES.map((s) => (
              <button
                key={s.token}
                type="button"
                onClick={() => void copyToken(s.hex)}
                className="group text-left border border-[var(--border-default)] bg-[var(--background-secondary)] hover:border-[var(--border-strong)] p-2.5 space-y-2 cursor-pointer"
                style={{ borderRadius: 'var(--radius-panel)' }}
              >
                <div
                  className="h-11 w-full border border-black/15"
                  style={{ backgroundColor: s.hex, borderRadius: 'var(--radius-subtle)' }}
                />
                <div className="space-y-0.5">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold text-[var(--foreground-primary)] truncate">
                      {s.label}
                    </span>
                    {copiedHex === s.hex ? (
                      <Check className="h-3 w-3 text-[var(--status-success)] shrink-0" />
                    ) : (
                      <Copy className="h-3 w-3 text-[var(--foreground-muted)] opacity-0 group-hover:opacity-100 shrink-0" />
                    )}
                  </div>
                  <p className="font-mono text-[10px] text-[var(--foreground-muted)]">{s.hex}</p>
                  <p className="text-[11px] text-[var(--foreground-secondary)] leading-snug">
                    {s.role}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Layer B Semantic Token Matrix */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="font-mono text-[11px] font-semibold tracking-[0.14em] uppercase text-[var(--foreground-muted)]">
              Layer B — Semantic Tokens (Active: {theme === 'dark' ? 'Dark Ink' : 'Paper Light'})
            </h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {semanticGroups.map((group) => (
              <div
                key={group.group}
                className="border border-[var(--border-default)] bg-[var(--background-secondary)] divide-y divide-[var(--border-subtle)]"
              >
                <div className="px-4 py-2.5 bg-[var(--background-elevated)] font-mono text-[11px] font-semibold text-[var(--foreground-primary)]">
                  {group.group}
                </div>
                {group.items.map((item) => (
                  <button
                    key={item.cssVar}
                    type="button"
                    onClick={() => void copyToken(`var(${item.cssVar})`)}
                    className="w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--interactive-hover)] cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="h-5 w-5 shrink-0 border border-[var(--border-strong)]"
                        style={{
                          backgroundColor: `var(${item.cssVar})`,
                          borderRadius: 'var(--radius-subtle)',
                        }}
                      />
                      <div className="min-w-0">
                        <p className="font-mono text-xs text-[var(--foreground-primary)] truncate">
                          {item.cssVar}
                        </p>
                        <p className="text-[11px] text-[var(--foreground-muted)] truncate">
                          {item.usage}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-[11px] text-[var(--foreground-secondary)] shrink-0">
                      {copiedHex === `var(${item.cssVar})` ? 'Copied' : item.value}
                    </span>
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 03. DUAL THEME SIDE-BY-SIDE SPECIMEN */}
      <section id="section-themes" className="space-y-5 scroll-mt-20">
        <CraftSectionHeader
          index="03"
          kicker="Dual-Theme Resolution"
          title="Warm Industrial Dark & Archival Paper Light"
          description="Both themes resolve through identical semantic tokens—Light Mode is crafted as printed studio paper rather than an inverted dark canvas."
        />

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {(['dark', 'light'] as const).map((mode) => {
            const t = semanticThemes[mode];
            const isActive = theme === mode;
            return (
              <div
                key={mode}
                className="border p-5 flex flex-col justify-between gap-5"
                style={{
                  backgroundColor: t.backgroundPrimary,
                  borderColor: isActive ? t.accentPrimary : t.borderStrong,
                  color: t.foregroundPrimary,
                  borderRadius: 'var(--radius-panel)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p
                      className="font-mono text-[10px] tracking-[0.14em] uppercase"
                      style={{ color: t.foregroundMuted }}
                    >
                      {mode === 'dark' ? 'PRIMARY THEME · WARM INK' : 'SECONDARY THEME · ARCHIVAL PAPER'}
                    </p>
                    <h3 className="mt-1 font-display text-xl font-bold">
                      {mode === 'dark' ? 'Dark Workshop Mode' : 'Light Editorial Mode'}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTheme(mode)}
                    className="px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
                    style={{
                      backgroundColor: isActive ? t.accentPrimary : t.interactiveDefault,
                      color: isActive ? t.accentPrimaryOnFill : t.foregroundPrimary,
                      border: `1px solid ${isActive ? t.accentPrimary : t.borderStrong}`,
                      borderRadius: 'var(--radius-control)',
                    }}
                  >
                    {isActive ? 'Active Theme' : `Activate ${mode === 'dark' ? 'Dark' : 'Light'}`}
                  </button>
                </div>

                {/* Inner surface stepping preview */}
                <div
                  className="p-4 border space-y-3"
                  style={{
                    backgroundColor: t.backgroundSecondary,
                    borderColor: t.borderDefault,
                    borderRadius: 'var(--radius-control)',
                  }}
                >
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span style={{ color: t.accentPrimary }}>PRJ-01 · ACTIVE CONTEXT</span>
                    <span style={{ color: t.statusSuccess }}>Live · Verified</span>
                  </div>
                  <p className="font-display text-base font-bold">
                    Semantic Token Continuity Check
                  </p>
                  <p className="text-xs leading-relaxed" style={{ color: t.foregroundSecondary }}>
                    Secondary prose, muted timestamps, and hairline structural dividers maintain ≥ 4.5:1 WCAG AA legibility across every stepped surface.
                  </p>
                  <div className="flex items-center gap-2 pt-1">
                    <span
                      className="px-3 py-1.5 text-xs font-semibold"
                      style={{
                        backgroundColor: t.accentPrimary,
                        color: t.accentPrimaryOnFill,
                        borderRadius: 'var(--radius-control)',
                      }}
                    >
                      Primary Action
                    </span>
                    <span
                      className="px-3 py-1.5 text-xs font-medium border"
                      style={{
                        backgroundColor: t.backgroundElevated,
                        borderColor: t.borderStrong,
                        color: t.foregroundPrimary,
                        borderRadius: 'var(--radius-control)',
                      }}
                    >
                      Secondary
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
