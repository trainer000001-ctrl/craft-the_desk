import { useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  Bot,
  CheckCircle2,
  Compass,
  FolderKanban,
  Inbox,
  Info,
  Loader2,
  Network,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { CraftSectionHeader } from '../CraftMark';
import { auditThemeContrast, primitiveIcons, primitiveMotion, useCraftTheme } from '@craft/design-tokens';

export function ComponentsAndQualitySpecimens() {
  const { theme, reducedMotion } = useCraftTheme();

  // Interactive button counter
  const [lastButtonAction, setLastButtonAction] = useState<string>('Click any control to verify active feedback');

  // Interactive input validation specimen
  const [validatedTitle, setValidatedTitle] = useState('CRDT');
  const [selectCategory, setSelectCategory] = useState('technology');
  const [searchSpecimen, setSearchSpecimen] = useState('');
  const titleTooShort = validatedTitle.trim().length > 0 && validatedTitle.trim().length < 5;

  // Interactive filter specimen (demonstrating interactive controls vs static text metadata)
  const [activeFilter, setActiveFilter] = useState<'all' | 'verified' | 'draft'>('all');

  // Interactive motion tester
  const [motionStep, setMotionStep] = useState<Record<string, boolean>>({
    micro: false,
    standard: false,
    panel: false,
    contextual: false,
  });

  // Contrast audit scope filter
  const [auditScope, setAuditScope] = useState<'active' | 'both'>('active');

  const contrastRows = useMemo(() => {
    if (auditScope === 'both') {
      return [...auditThemeContrast('dark'), ...auditThemeContrast('light')];
    }
    return auditThemeContrast(theme);
  }, [auditScope, theme]);

  const toggleAllMotion = () => {
    const nextVal = !motionStep.micro;
    setMotionStep({
      micro: nextVal,
      standard: nextVal,
      panel: nextVal,
      contextual: nextVal,
    });
  };

  return (
    <div className="space-y-12">
      {/* 08. BUTTONS & 09. INPUTS */}
      <section id="section-controls" className="space-y-5 scroll-mt-20">
        <CraftSectionHeader
          index="08 / 09"
          kicker="Interactive Primitives"
          title="Button Variants & Input Validation States"
          description="Restrained 3px control radii, clear visual hierarchy with one dominant Signal Orange action, and explicit validation feedback."
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* 08. Buttons */}
          <div className="lg:col-span-6 border border-[var(--border-default)] bg-[var(--background-secondary)] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-mono text-[11px] font-semibold tracking-[0.14em] uppercase text-[var(--foreground-muted)]">
                08. BUTTON VARIANTS
              </h3>
              <span className="font-mono text-[11px] text-[var(--accent-primary)]">
                {lastButtonAction}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setLastButtonAction('Primary CTA triggered')}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-primary-on-fill)] text-xs font-semibold cursor-pointer whitespace-nowrap"
                style={{ borderRadius: 'var(--radius-control)' }}
              >
                <Plus className="h-3.5 w-3.5" />
                Primary Action
              </button>

              <button
                type="button"
                onClick={() => setLastButtonAction('Secondary button triggered')}
                className="inline-flex items-center gap-1.5 px-4 py-2 border border-[var(--border-strong)] bg-[var(--interactive-default)] hover:bg-[var(--interactive-hover)] text-[var(--foreground-primary)] text-xs font-medium cursor-pointer whitespace-nowrap"
                style={{ borderRadius: 'var(--radius-control)' }}
              >
                Secondary
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setLastButtonAction('Ghost action triggered')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-[var(--foreground-secondary)] hover:text-[var(--foreground-primary)] hover:bg-[var(--interactive-hover)] text-xs font-medium cursor-pointer whitespace-nowrap"
                style={{ borderRadius: 'var(--radius-control)' }}
              >
                Ghost Action
              </button>

              <button
                type="button"
                onClick={() => setLastButtonAction('Destructive action triggered')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[var(--status-danger)] text-[var(--status-danger)] hover:bg-[var(--interactive-hover)] text-xs font-medium cursor-pointer whitespace-nowrap"
                style={{ borderRadius: 'var(--radius-control)' }}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </button>

              <button
                type="button"
                disabled
                className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[var(--border-subtle)] bg-[var(--interactive-disabled)] text-[var(--foreground-muted)] text-xs font-medium opacity-60 cursor-not-allowed whitespace-nowrap"
                style={{ borderRadius: 'var(--radius-control)' }}
              >
                Disabled
              </button>
            </div>

            <div className="border-t border-[var(--border-subtle)] pt-3.5 flex flex-wrap items-center gap-2.5">
              <span className="font-mono text-[10px] text-[var(--foreground-muted)] mr-1">
                COMPACT SIZE:
              </span>
              <button
                type="button"
                onClick={() => setLastButtonAction('Compact primary triggered')}
                className="px-3 py-1.5 bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-primary-on-fill)] text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                style={{ borderRadius: 'var(--radius-control)' }}
              >
                Compile
              </button>
              <button
                type="button"
                onClick={() => setLastButtonAction('Compact secondary triggered')}
                className="px-3 py-1.5 border border-[var(--border-strong)] bg-[var(--background-elevated)] hover:bg-[var(--interactive-hover)] text-[var(--foreground-primary)] text-[11px] font-medium cursor-pointer whitespace-nowrap"
                style={{ borderRadius: 'var(--radius-control)' }}
              >
                Inspect
              </button>
            </div>
          </div>

          {/* 09. Inputs */}
          <div className="lg:col-span-6 border border-[var(--border-default)] bg-[var(--background-secondary)] p-5 space-y-4">
            <h3 className="font-mono text-[11px] font-semibold tracking-[0.14em] uppercase text-[var(--foreground-muted)]">
              09. INPUT VARIANTS & LIVE VALIDATION
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Live validated input */}
              <div>
                <label
                  htmlFor="lab-validated-input"
                  className="block font-mono text-[10px] tracking-[0.12em] uppercase text-[var(--foreground-muted)] mb-1"
                >
                  Canonical Title (min 5 chars)
                </label>
                <input
                  id="lab-validated-input"
                  type="text"
                  value={validatedTitle}
                  onChange={(e) => setValidatedTitle(e.target.value)}
                  aria-invalid={titleTooShort}
                  className={`w-full border bg-[var(--background-primary)] px-3 py-2 text-xs text-[var(--foreground-primary)] focus:outline-none ${
                    titleTooShort
                      ? 'border-[var(--status-danger)]'
                      : validatedTitle.trim().length >= 5
                        ? 'border-[var(--status-success)]'
                        : 'border-[var(--border-default)] focus:border-[var(--border-focus)]'
                  }`}
                  style={{ borderRadius: 'var(--radius-control)' }}
                />
                {titleTooShort ? (
                  <p role="alert" className="mt-1 text-[11px] text-[var(--status-danger)]">
                    Enter at least 5 characters (currently {validatedTitle.trim().length}).
                  </p>
                ) : (
                  <p className="mt-1 text-[11px] text-[var(--status-success)]">
                    Valid canonical title format.
                  </p>
                )}
              </div>

              {/* Select input */}
              <div>
                <label
                  htmlFor="lab-select-input"
                  className="block font-mono text-[10px] tracking-[0.12em] uppercase text-[var(--foreground-muted)] mb-1"
                >
                  Classification Select
                </label>
                <select
                  id="lab-select-input"
                  value={selectCategory}
                  onChange={(e) => setSelectCategory(e.target.value)}
                  className="w-full border border-[var(--border-default)] bg-[var(--background-primary)] px-3 py-2 text-xs text-[var(--foreground-primary)] focus:border-[var(--border-focus)] focus:outline-none"
                  style={{ borderRadius: 'var(--radius-control)' }}
                >
                  <option value="technology">Technology</option>
                  <option value="concept">Concept</option>
                  <option value="research">Research</option>
                  <option value="decision">Decision (ADR)</option>
                </select>
              </div>

              {/* Search input */}
              <div className="relative">
                <label
                  htmlFor="lab-search-input"
                  className="block font-mono text-[10px] tracking-[0.12em] uppercase text-[var(--foreground-muted)] mb-1"
                >
                  Command Search Input
                </label>
                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-[var(--foreground-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="lab-search-input"
                    type="text"
                    value={searchSpecimen}
                    onChange={(e) => setSearchSpecimen(e.target.value)}
                    placeholder="Search tokens or entities..."
                    className="w-full border border-[var(--border-default)] bg-[var(--background-primary)] pl-8 pr-3 py-2 text-xs text-[var(--foreground-primary)] placeholder:text-[var(--foreground-muted)] focus:border-[var(--border-focus)] focus:outline-none"
                    style={{ borderRadius: 'var(--radius-control)' }}
                  />
                </div>
              </div>

              {/* Disabled input */}
              <div>
                <label
                  htmlFor="lab-disabled-input"
                  className="block font-mono text-[10px] tracking-[0.12em] uppercase text-[var(--foreground-muted)] mb-1"
                >
                  Disabled / Read-Only Field
                </label>
                <input
                  id="lab-disabled-input"
                  type="text"
                  disabled
                  value="sha256:9f2a8c1e74b"
                  className="w-full border border-[var(--border-subtle)] bg-[var(--interactive-disabled)] px-3 py-2 font-mono text-xs text-[var(--foreground-muted)] cursor-not-allowed"
                  style={{ borderRadius: 'var(--radius-control)' }}
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 10. STATUS INDICATORS & 11. EDITORIAL METADATA / BADGES */}
      <section id="section-status" className="space-y-5 scroll-mt-20">
        <CraftSectionHeader
          index="10 / 11"
          kicker="Semantic States & Metadata Discipline"
          title="Non-Color-Only Status Indicators & Editorial Stamps"
          description="Every status pairs an explicit icon and label with its semantic hue. Static metadata remains clean unboxed typography—bordered tabs are reserved for interactive filters."
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* 10. Status Indicators */}
          <div className="lg:col-span-7 border border-[var(--border-default)] bg-[var(--background-secondary)] p-5 space-y-3">
            <h3 className="font-mono text-[11px] font-semibold tracking-[0.14em] uppercase text-[var(--foreground-muted)]">
              10. SIX SEMANTIC STATUS STATES
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {[
                {
                  name: 'Success / Verified',
                  token: '--status-success',
                  Icon: CheckCircle2,
                  desc: 'Compiled and corroborated',
                },
                {
                  name: 'Warning / Review',
                  token: '--status-warning',
                  Icon: AlertTriangle,
                  desc: 'Duplicate overlap detected',
                },
                {
                  name: 'Danger / Failed',
                  token: '--status-danger',
                  Icon: AlertCircle,
                  desc: 'Contradiction or parse error',
                },
                {
                  name: 'Information',
                  token: '--status-information',
                  Icon: Info,
                  desc: 'Linked source provenance',
                },
                {
                  name: 'Processing',
                  token: '--status-processing',
                  Icon: Loader2,
                  desc: 'Agent extraction running',
                },
                {
                  name: 'Neutral / Idle',
                  token: '--status-neutral',
                  Icon: Activity,
                  desc: 'Archived or standby agent',
                },
              ].map(({ name, token, Icon, desc }) => (
                <div
                  key={name}
                  className="border border-[var(--border-subtle)] bg-[var(--background-primary)] p-3 flex items-start gap-2.5"
                >
                  <Icon
                    className="h-4 w-4 shrink-0 mt-0.5"
                    style={{ color: `var(${token})` }}
                  />
                  <div className="min-w-0">
                    <p
                      className="font-mono text-xs font-semibold"
                      style={{ color: `var(${token})` }}
                    >
                      {name}
                    </p>
                    <p className="text-[11px] text-[var(--foreground-secondary)]">{desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 11. Editorial Metadata vs Interactive Filter Controls */}
          <div className="lg:col-span-5 border border-[var(--border-default)] bg-[var(--background-secondary)] p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <h3 className="font-mono text-[11px] font-semibold tracking-[0.14em] uppercase text-[var(--foreground-muted)]">
                11. METADATA STAMPS VS. INTERACTIVE FILTERS
              </h3>

              <div className="border border-[var(--border-subtle)] bg-[var(--background-primary)] p-3.5 space-y-1.5">
                <p className="font-mono text-[10px] text-[var(--foreground-muted)]">
                  STATIC METADATA (UNBOXED TYPOGRAPHY)
                </p>
                <p className="font-mono text-xs text-[var(--foreground-secondary)]">
                  <span className="text-[var(--accent-primary)] font-semibold">ADR-014</span>
                  <span className="mx-2 text-[var(--border-strong)]">/</span>
                  <span>Architecture</span>
                  <span className="mx-2 text-[var(--border-strong)]">·</span>
                  <span>Dec 16, 2026</span>
                  <span className="mx-2 text-[var(--border-strong)]">·</span>
                  <span className="text-[var(--status-success)]">Verified</span>
                </p>
              </div>

              <div className="border border-[var(--border-subtle)] bg-[var(--background-primary)] p-3.5 space-y-2">
                <p className="font-mono text-[10px] text-[var(--foreground-muted)]">
                  INTERACTIVE FILTER CONTROLS (FUNCTIONAL BUTTONS)
                </p>
                <div className="inline-flex border border-[var(--border-default)] bg-[var(--background-secondary)] p-0.5">
                  {(['all', 'verified', 'draft'] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setActiveFilter(tab)}
                      className={`px-3 py-1 text-xs font-medium capitalize cursor-pointer whitespace-nowrap ${
                        activeFilter === tab
                          ? 'bg-[var(--background-elevated)] text-[var(--foreground-primary)] font-semibold'
                          : 'text-[var(--foreground-muted)] hover:text-[var(--foreground-primary)]'
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
                <p className="font-mono text-[11px] text-[var(--foreground-secondary)]">
                  Active filter: <strong className="text-[var(--foreground-primary)]">{activeFilter}</strong>
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between font-mono text-[11px] text-[var(--foreground-muted)] border-t border-[var(--border-subtle)] pt-3">
              <span>NUMERIC COUNTER STAMP</span>
              <span className="px-2 py-0.5 bg-[var(--background-elevated)] border border-[var(--border-default)] text-[var(--foreground-primary)]">
                12
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 12. ICONOGRAPHY & 13. MOTION */}
      <section id="section-motion" className="space-y-5 scroll-mt-20">
        <CraftSectionHeader
          index="12 / 13"
          kicker="Iconography & Motion"
          title="Consistent Line Icons & Calibrated Interaction Timings"
          description="Lucide line iconography at 1.75 stroke weight paired with responsive 120ms–280ms compositor-only transitions that respect reduced-motion preferences."
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* 12. Iconography */}
          <div className="lg:col-span-5 border border-[var(--border-default)] bg-[var(--background-secondary)] p-5 space-y-4">
            <div className="flex items-center justify-between font-mono text-[10px] text-[var(--foreground-muted)]">
              <span>12. LUCIDE LINE SYSTEM (STROKE {primitiveIcons.strokeWidth.standard})</span>
              <span>NO EMOJI UI ICONS</span>
            </div>

            <div className="grid grid-cols-4 gap-2.5 text-center">
              {[
                { label: 'Desk', Icon: Compass },
                { label: 'Inbox', Icon: Inbox },
                { label: 'Knowledge', Icon: BookOpen },
                { label: 'Projects', Icon: FolderKanban },
                { label: 'Graph', Icon: Network },
                { label: 'Agents', Icon: Bot },
                { label: 'Activity', Icon: Activity },
                { label: 'Extract', Icon: Sparkles },
              ].map(({ label, Icon }) => (
                <div
                  key={label}
                  className="border border-[var(--border-subtle)] bg-[var(--background-primary)] py-3 px-2 flex flex-col items-center gap-1.5"
                >
                  <Icon className="h-4 w-4 text-[var(--foreground-primary)]" strokeWidth={1.75} />
                  <span className="font-mono text-[10px] text-[var(--foreground-muted)]">
                    {label}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex items-end justify-between border-t border-[var(--border-subtle)] pt-3">
              {Object.entries(primitiveIcons.sizes).map(([key, px]) => (
                <div key={key} className="flex flex-col items-center gap-1">
                  <Network size={px} strokeWidth={1.75} className="text-[var(--accent-primary)]" />
                  <span className="font-mono text-[10px] text-[var(--foreground-muted)]">
                    {key} · {px}px
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* 13. Motion Examples */}
          <div className="lg:col-span-7 border border-[var(--border-default)] bg-[var(--background-secondary)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-mono text-[11px] font-semibold tracking-[0.14em] uppercase text-[var(--foreground-muted)]">
                  13. INTERACTIVE MOTION RAILS ({reducedMotion ? 'REDUCED MOTION ON' : 'NORMAL'})
                </h3>
                <p className="text-xs text-[var(--foreground-secondary)] mt-0.5">
                  Compositor-only transform curves (`cubic-bezier(0.16, 1, 0.3, 1)`). Zero bounce or continuous idle animation.
                </p>
              </div>
              <button
                type="button"
                onClick={toggleAllMotion}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[var(--accent-primary)] text-[var(--accent-primary-on-fill)] text-xs font-semibold cursor-pointer whitespace-nowrap"
                style={{ borderRadius: 'var(--radius-control)' }}
              >
                <Play className="h-3.5 w-3.5" />
                Trigger All
              </button>
            </div>

            <div className="space-y-2.5">
              {(
                [
                  ['micro', 'Micro Interaction', primitiveMotion.durations.micro, 'Button & checkbox feedback'],
                  ['standard', 'Standard Transition', primitiveMotion.durations.standard, 'Inputs, tabs, hover states'],
                  ['panel', 'Panel Transition', primitiveMotion.durations.panel, 'Drawers & side inspector'],
                  ['contextual', 'Contextual Shift', primitiveMotion.durations.contextual, 'Modals & view focus'],
                ] as const
              ).map(([key, label, ms, role]) => {
                const moved = motionStep[key];
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setMotionStep((prev) => ({ ...prev, [key]: !prev[key] }))}
                    className="w-full text-left border border-[var(--border-subtle)] bg-[var(--background-primary)] p-3 hover:border-[var(--border-strong)] cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-xs font-medium text-[var(--foreground-primary)]">
                        {label}{' '}
                        <span className="text-[var(--foreground-muted)] font-normal">· {role}</span>
                      </span>
                      <span className="font-mono text-[11px] text-[var(--accent-primary)]">
                        {ms}ms
                      </span>
                    </div>
                    <div className="h-2 w-full bg-[var(--background-elevated)] overflow-hidden relative">
                      <div
                        className="h-full w-16 bg-[var(--accent-primary)]"
                        style={{
                          transform: moved ? 'translateX(260%)' : 'translateX(0%)',
                          transition: `transform ${ms}ms ${primitiveMotion.easings.standard}`,
                        }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 14. ACCESSIBILITY & AUTOMATED WCAG AA AUDIT */}
      <section id="section-accessibility" className="space-y-5 scroll-mt-20">
        <CraftSectionHeader
          index="14"
          kicker="Accessibility & Automated Audit"
          title="Programmatic WCAG 2.1 AA Contrast Matrix"
          description="Computed live from CRAFT's Layer B semantic token modules—every primary foreground/background pair is verified >= 4.5:1 across both Dark and Light themes."
          rightSlot={
            <div className="inline-flex border border-[var(--border-default)] bg-[var(--background-secondary)] p-0.5">
              <button
                type="button"
                onClick={() => setAuditScope('active')}
                className={`px-3 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap ${
                  auditScope === 'active'
                    ? 'bg-[var(--background-elevated)] text-[var(--foreground-primary)] font-semibold'
                    : 'text-[var(--foreground-muted)]'
                }`}
              >
                Active Theme (11)
              </button>
              <button
                type="button"
                onClick={() => setAuditScope('both')}
                className={`px-3 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap ${
                  auditScope === 'both'
                    ? 'bg-[var(--background-elevated)] text-[var(--foreground-primary)] font-semibold'
                    : 'text-[var(--foreground-muted)]'
                }`}
              >
                Both Themes (22)
              </button>
            </div>
          }
        />

        <div className="border border-[var(--border-default)] bg-[var(--background-secondary)] overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-default)] bg-[var(--background-elevated)] font-mono text-[10px] text-[var(--foreground-muted)]">
                <th className="py-2.5 px-4">PREVIEW</th>
                <th className="py-2.5 px-4">PAIRING & SEMANTIC TOKENS</th>
                <th className="py-2.5 px-4">HEX VALUES</th>
                <th className="py-2.5 px-4 text-right">RATIO</th>
                <th className="py-2.5 px-4 text-right">WCAG</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {contrastRows.map((row) => (
                <tr key={`${row.theme}-${row.id}`}>
                  <td className="py-2.5 px-4">
                    <span
                      className="inline-flex items-center px-2.5 py-1 font-mono text-[11px] font-semibold border border-black/15"
                      style={{
                        backgroundColor: row.backgroundHex,
                        color: row.foregroundHex,
                        borderRadius: 'var(--radius-subtle)',
                      }}
                    >
                      Aa 14px
                    </span>
                  </td>
                  <td className="py-2.5 px-4">
                    <p className="font-medium text-[var(--foreground-primary)]">
                      {row.label}{' '}
                      <span className="font-mono text-[10px] text-[var(--foreground-muted)] uppercase">
                        ({row.theme})
                      </span>
                    </p>
                    <p className="font-mono text-[10px] text-[var(--foreground-muted)]">
                      --{row.foregroundToken} on --{row.backgroundToken}
                    </p>
                  </td>
                  <td className="py-2.5 px-4 font-mono text-[11px] text-[var(--foreground-secondary)]">
                    {row.foregroundHex} / {row.backgroundHex}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono font-semibold text-[var(--foreground-primary)]">
                    {row.ratio.toFixed(2)}:1
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono font-semibold">
                    <span
                      className={
                        row.passes ? 'text-[var(--status-success)]' : 'text-[var(--status-danger)]'
                      }
                    >
                      {row.passes ? `PASS · ${row.level}` : 'FAIL'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
