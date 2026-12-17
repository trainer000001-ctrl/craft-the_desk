import { CraftSectionHeader } from '../CraftMark';
import { useCraftTheme } from '@craft/design-tokens';
import {
  densityProfiles,
  primitiveRadii,
  primitiveResponsive,
  primitiveSpacing,
  primitiveTypography,
  type CraftDensityMode,
  type TypographyTokenKey,
} from '@craft/design-tokens';

const TYPE_SPECIMENS: Array<{ key: TypographyTokenKey; label: string; sample: string }> = [
  { key: 'display', label: 'Display', sample: 'THE UNIVERSAL WORKSPACE BRAIN' },
  { key: 'h1', label: 'Heading 1', sample: 'Knowledge Compiles Into Durable Memory' },
  { key: 'h2', label: 'Heading 2', sample: 'Editorial Hierarchy Over Generic Templates' },
  { key: 'h3', label: 'Heading 3', sample: 'Provenance Ledger & Human Review' },
  { key: 'h4', label: 'Heading 4', sample: 'Connected Research Context' },
  {
    key: 'bodyLarge',
    label: 'Body Large',
    sample:
      'Long-form knowledge pages use comfortable line heights and balanced 65ch measures for sustained daily reading.',
  },
  {
    key: 'bodyRegular',
    label: 'Body Regular',
    sample:
      'Default workspace prose balances high information density with effortless scanning across notes, summaries, and agent activity.',
  },
  {
    key: 'bodySmall',
    label: 'Body Small',
    sample: 'Secondary descriptions, inspector details, and compact inline annotations.',
  },
  {
    key: 'caption',
    label: 'Caption',
    sample: 'Supporting helper copy, figure notes, and field guidance.',
  },
  {
    key: 'metadata',
    label: 'Metadata',
    sample: '2026-12-16 11:42 · sha256:9f2a8c1 · 16 links · 48ms',
  },
  {
    key: 'technicalLabel',
    label: 'Technical Label',
    sample: '04 / TYPOGRAPHIC SPECIFICATION · TOKEN LAYER A',
  },
  { key: 'button', label: 'Button', sample: 'Approve & Compile Source' },
  { key: 'navigation', label: 'Navigation', sample: '01 Desk · 02 Inbox · 03 Knowledge' },
];

export function TypographyAndSpacingSpecimens() {
  const { density, setDensity } = useCraftTheme();

  return (
    <div className="space-y-12">
      {/* 04. TYPOGRAPHY HIERARCHY */}
      <section id="section-typography" className="space-y-5 scroll-mt-20">
        <CraftSectionHeader
          index="04"
          kicker="Typography System"
          title="Expressive Display, Readable Body & Tabular Monospace"
          description="2+1 font discipline: Bricolage Grotesque for expressive industrial headings, DM Sans for sustained reading, and IBM Plex Mono with tabular figures for technical metadata."
        />

        {/* Font Trio Overview */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="border border-[var(--border-default)] bg-[var(--background-secondary)] p-4 space-y-2">
            <span className="font-mono text-[10px] tracking-[0.14em] uppercase text-[var(--accent-primary)]">
              DISPLAY FACE
            </span>
            <p className="font-display text-2xl font-bold text-[var(--foreground-primary)]">
              Bricolage Grotesque
            </p>
            <p className="text-xs text-[var(--foreground-secondary)]">
              Weights 500, 600, 700. High-personality editorial headlines and section anchors. Never used for small technical copy.
            </p>
          </div>
          <div className="border border-[var(--border-default)] bg-[var(--background-secondary)] p-4 space-y-2">
            <span className="font-mono text-[10px] tracking-[0.14em] uppercase text-[var(--accent-primary)]">
              BODY & INTERFACE FACE
            </span>
            <p className="text-2xl font-semibold text-[var(--foreground-primary)]">DM Sans</p>
            <p className="text-xs text-[var(--foreground-secondary)]">
              Weights 400, 500, 600. Neutral warmth and crisp aperture for dense panels and multi-paragraph wikis.
            </p>
          </div>
          <div className="border border-[var(--border-default)] bg-[var(--background-secondary)] p-4 space-y-2">
            <span className="font-mono text-[10px] tracking-[0.14em] uppercase text-[var(--accent-primary)]">
              TECHNICAL METADATA FACE
            </span>
            <p className="font-mono text-2xl font-medium text-[var(--foreground-primary)]">
              IBM Plex Mono
            </p>
            <p className="text-xs text-[var(--foreground-secondary)]">
              Tabular numerals enforced globally for timestamps, counts, hashes, and numbered indices.
            </p>
          </div>
        </div>

        {/* Complete 13-Token Type Scale */}
        <div className="border border-[var(--border-default)] bg-[var(--background-secondary)] divide-y divide-[var(--border-subtle)]">
          {TYPE_SPECIMENS.map(({ key, label, sample }) => {
            const spec = primitiveTypography.scale[key];
            const familyCss =
              spec.family === 'display'
                ? 'var(--font-display)'
                : spec.family === 'mono'
                  ? 'var(--font-mono)'
                  : 'var(--font-sans)';
            return (
              <div
                key={key}
                className="p-4 grid grid-cols-1 lg:grid-cols-12 gap-3 items-baseline"
              >
                <div className="lg:col-span-3 space-y-0.5">
                  <p className="text-xs font-semibold text-[var(--foreground-primary)]">{label}</p>
                  <p className="font-mono text-[10px] text-[var(--foreground-muted)]">
                    {spec.px}px / {spec.lineHeight} · w{spec.weight} · {spec.family}
                  </p>
                </div>
                <div className="lg:col-span-9 min-w-0">
                  <p
                    className="text-[var(--foreground-primary)] break-words"
                    style={{
                      fontFamily: familyCss,
                      fontSize: spec.size,
                      lineHeight: spec.lineHeight,
                      fontWeight: spec.weight,
                      letterSpacing: spec.tracking,
                      textTransform: spec.transform as 'none' | 'uppercase',
                    }}
                  >
                    {sample}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Long-form Reading Specimen */}
        <div className="border border-[var(--border-default)] bg-[var(--background-secondary)] p-6">
          <p className="font-mono text-[10px] tracking-[0.14em] uppercase text-[var(--foreground-muted)] mb-2">
            LONG-FORM KNOWLEDGE READING MEASURE (MAX 68CH)
          </p>
          <div className="max-w-[68ch] space-y-3">
            <h3 className="font-display text-xl font-bold text-[var(--foreground-primary)]">
              Why Persistent Provenance Matters in Human–Agent Workspaces
            </h3>
            <p className="text-[15px] leading-[1.68] text-[var(--foreground-secondary)]">
              When an agent proposes a synthesis across three research drafts, legibility is not an ornament—it is an audit surface. Every claim remains anchored to its verbatim source hash{' '}
              <code className="font-mono text-xs text-[var(--accent-primary)]">sha256:9f2a8c1</code>{' '}
              so reviewers can inspect disagreements without leaving the reading flow.
            </p>
          </div>
        </div>
      </section>

      {/* 05. SPACING SCALE & DENSITY SYSTEM */}
      <section id="section-spacing" className="space-y-5 scroll-mt-20">
        <CraftSectionHeader
          index="05"
          kicker="Spacing & Density"
          title="4px Base Grid & Three Live Density Profiles"
          description="Every layout gap, panel inset, and control height derives from the 4px primitive scale and adapts cleanly across Compact, Comfortable, and Spacious modes."
          rightSlot={
            <div
              role="group"
              aria-label="Density mode selector"
              className="inline-flex border border-[var(--border-default)] bg-[var(--background-secondary)] p-0.5"
              style={{ borderRadius: 'var(--radius-control)' }}
            >
              {(['compact', 'comfortable', 'spacious'] as CraftDensityMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setDensity(mode)}
                  aria-pressed={density === mode}
                  className={`px-3 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap ${
                    density === mode
                      ? 'bg-[var(--accent-primary)] text-[var(--accent-primary-on-fill)] font-semibold'
                      : 'text-[var(--foreground-secondary)] hover:text-[var(--foreground-primary)]'
                  }`}
                  style={{ borderRadius: 'var(--radius-subtle)' }}
                >
                  {densityProfiles[mode].label}
                </button>
              ))}
            </div>
          }
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* 4px Scale Ruler */}
          <div className="lg:col-span-6 border border-[var(--border-default)] bg-[var(--background-secondary)] p-4 space-y-2">
            <p className="font-mono text-[10px] tracking-[0.14em] uppercase text-[var(--foreground-muted)] mb-3">
              PRIMITIVE SPACING RULER (0px — 80px)
            </p>
            <div className="space-y-2">
              {Object.entries(primitiveSpacing).map(([step, px]) => (
                <div key={step} className="flex items-center gap-3 font-mono text-xs">
                  <span className="w-20 text-[var(--foreground-muted)] shrink-0">
                    --space-{step}
                  </span>
                  <span className="w-10 text-right text-[var(--foreground-primary)] shrink-0">
                    {px}px
                  </span>
                  <div className="flex-1 h-3.5 bg-[var(--background-primary)] border border-[var(--border-subtle)] flex items-center">
                    <div
                      className="h-full bg-[var(--accent-primary)]"
                      style={{ width: `${Math.max(px === 0 ? 0 : 4, px * 2.4)}px`, maxWidth: '100%' }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Live Density Workbench Specimen */}
          <div className="lg:col-span-6 border border-[var(--border-default)] bg-[var(--background-secondary)] p-4 flex flex-col justify-between gap-4">
            <div className="space-y-1">
              <p className="font-mono text-[10px] tracking-[0.14em] uppercase text-[var(--accent-primary)]">
                LIVE DENSITY SPECIMEN · {densityProfiles[density].label.toUpperCase()}
              </p>
              <p className="text-xs text-[var(--foreground-secondary)]">
                {densityProfiles[density].summary}
              </p>
            </div>

            <div
              data-testid="density-preview-panel"
              className="border border-[var(--border-strong)] bg-[var(--background-primary)] transition-all"
              style={{
                padding: 'var(--density-panel-pad)',
                borderRadius: 'var(--radius-panel)',
              }}
            >
              <div
                className="flex flex-col"
                style={{ gap: 'var(--density-item-gap)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-sm font-bold text-[var(--foreground-primary)]">
                    Active Density Container
                  </span>
                  <span className="font-mono text-[10px] text-[var(--foreground-muted)]">
                    pad {densityProfiles[density].panelPadding}px · gap {densityProfiles[density].itemGap}px
                  </span>
                </div>
                <p className="text-xs text-[var(--foreground-secondary)]">
                  Switch Compact, Comfortable, and Spacious above to observe real `--density-*` CSS token reflow.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="inline-flex items-center bg-[var(--accent-primary)] text-[var(--accent-primary-on-fill)] text-xs font-semibold"
                    style={{
                      height: 'var(--density-control-h)',
                      paddingInline: 'var(--density-control-px)',
                      borderRadius: 'var(--radius-control)',
                    }}
                  >
                    Control ({densityProfiles[density].controlHeight}px)
                  </span>
                  <span
                    className="inline-flex items-center border border-[var(--border-strong)] bg-[var(--background-elevated)] text-xs text-[var(--foreground-primary)]"
                    style={{
                      height: 'var(--density-control-h)',
                      paddingInline: 'var(--density-control-px)',
                      borderRadius: 'var(--radius-control)',
                    }}
                  >
                    Secondary
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 font-mono text-[10px] text-[var(--foreground-muted)] border-t border-[var(--border-subtle)] pt-3">
              <div>Compact: 12px pad</div>
              <div>Comfortable: 20px pad</div>
              <div>Spacious: 32px pad</div>
            </div>
          </div>
        </div>
      </section>

      {/* 06. SURFACES & ELEVATION + 07. GEOMETRY & RESPONSIVE TOKENS */}
      <section id="section-surfaces" className="space-y-5 scroll-mt-20">
        <CraftSectionHeader
          index="06 / 07"
          kicker="Surfaces, Geometry & Responsive Tokens"
          title="Layered Surfaces, Restrained Radii & Breakpoint System"
          description="Flat architectural stepping with 1px borders and tight 2px–6px radii—never soft floating bubble cards."
        />

        {/* Surface Hierarchy */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {[
            {
              name: 'Canvas',
              token: '--background-primary',
              bg: 'var(--background-primary)',
              fg: 'var(--foreground-primary)',
              note: 'Base viewport field',
            },
            {
              name: 'Surface',
              token: '--background-secondary',
              bg: 'var(--background-secondary)',
              fg: 'var(--foreground-primary)',
              note: 'Primary workspace panels',
            },
            {
              name: 'Elevated',
              token: '--background-elevated',
              bg: 'var(--background-elevated)',
              fg: 'var(--foreground-primary)',
              note: 'Active rows & controls',
            },
            {
              name: 'Overlay',
              token: '--background-overlay',
              bg: 'var(--background-overlay)',
              fg: 'var(--foreground-primary)',
              note: 'Menus, modals & hovers',
              shadow: 'var(--elevation-overlay)',
            },
            {
              name: 'Editorial',
              token: '--background-editorial',
              bg: 'var(--background-editorial)',
              fg: 'var(--foreground-editorial)',
              note: 'High-contrast paper/ink spotlight',
            },
          ].map((s) => (
            <div
              key={s.name}
              className="border border-[var(--border-strong)] p-4 flex flex-col justify-between gap-6"
              style={{
                backgroundColor: s.bg,
                color: s.fg,
                boxShadow: s.shadow,
                borderRadius: 'var(--radius-panel)',
              }}
            >
              <div className="space-y-1">
                <p className="font-display text-sm font-bold">{s.name}</p>
                <p className="font-mono text-[10px] opacity-75">{s.token}</p>
              </div>
              <p className="text-xs opacity-85">{s.note}</p>
            </div>
          ))}
        </div>

        {/* Radii & Responsive Layout Spec */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Radii & Border Tokens */}
          <div className="lg:col-span-6 border border-[var(--border-default)] bg-[var(--background-secondary)] p-4 space-y-3">
            <p className="font-mono text-[10px] tracking-[0.14em] uppercase text-[var(--foreground-muted)]">
              GEOMETRY & RADIUS SCALE (NO EXCESSIVE PILLS)
            </p>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
              {Object.entries(primitiveRadii).map(([name, px]) => (
                <div key={name} className="flex flex-col items-center gap-2 text-center">
                  <div
                    className="h-12 w-12 border border-[var(--border-strong)] bg-[var(--background-elevated)]"
                    style={{ borderRadius: px === 9999 ? '9999px' : `${px}px` }}
                  />
                  <div>
                    <p className="font-mono text-[10px] text-[var(--foreground-primary)]">{name}</p>
                    <p className="font-mono text-[10px] text-[var(--foreground-muted)]">
                      {px === 9999 ? 'full*' : `${px}px`}
                    </p>
                  </div>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-[var(--foreground-muted)]">
              *full (9999px) is reserved strictly for avatars and genuine live connection indicators.
            </p>
          </div>

          {/* Responsive Breakpoints & Containers */}
          <div className="lg:col-span-6 border border-[var(--border-default)] bg-[var(--background-secondary)] p-4 space-y-3">
            <p className="font-mono text-[10px] tracking-[0.14em] uppercase text-[var(--foreground-muted)]">
              RESPONSIVE BREAKPOINTS & LAYOUT CONTAINERS
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {Object.entries(primitiveResponsive.breakpoints).map(([bp, px]) => (
                <div
                  key={bp}
                  className="border border-[var(--border-subtle)] bg-[var(--background-primary)] p-2.5"
                >
                  <p className="font-mono text-[10px] text-[var(--accent-primary)]">{px}px</p>
                  <p className="text-xs font-medium text-[var(--foreground-primary)] capitalize">
                    {bp.replace(/([A-Z])/g, ' $1')}
                  </p>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-x-5 gap-y-1 font-mono text-[11px] text-[var(--foreground-secondary)] pt-1">
              <span>Reading max: {primitiveResponsive.containers.readingMax}px</span>
              <span>Workspace max: {primitiveResponsive.containers.workspaceMax}px</span>
              <span>Sidebar: {primitiveResponsive.containers.sidebarExpanded}px / {primitiveResponsive.containers.sidebarCollapsed}px</span>
              <span>Inspector: {primitiveResponsive.containers.inspectorWidth}px</span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
