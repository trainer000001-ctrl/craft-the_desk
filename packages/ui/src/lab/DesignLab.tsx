import { Moon, SlidersHorizontal, Sun } from 'lucide-react';
import { CraftMark, CraftSignalStripes } from '../CraftMark';
import { auditAllThemes, densityProfiles, useCraftTheme, type CraftDensityMode } from '@craft/design-tokens';
import { BrandAndColorSpecimens } from './BrandAndColorSpecimens';
import { TypographyAndSpacingSpecimens } from './TypographyAndSpacingSpecimens';
import { ComponentsAndQualitySpecimens } from './ComponentsAndQualitySpecimens';

const TOTAL_AUDITED_PAIRS = auditAllThemes();
const PASSING_PAIRS = TOTAL_AUDITED_PAIRS.filter((entry) => entry.passes).length;

const SECTION_LINKS = [
  { href: '#section-brand', label: 'Brand' },
  { href: '#section-color', label: 'Color' },
  { href: '#section-typography', label: 'Typography' },
  { href: '#section-surfaces', label: 'Surfaces' },
  { href: '#section-controls', label: 'Controls' },
  { href: '#section-accessibility', label: 'Accessibility' },
];

export function DesignLab({ embedded = true }: { embedded?: boolean }) {
  const { theme, toggleTheme, density, setDensity, reducedMotion, setReducedMotion } =
    useCraftTheme();

  const content = (
    <div id="top" className="space-y-12 pb-8">
      {/* Editorial Foundation Masthead */}
      <section
        aria-label="CRAFT Design DNA Masthead"
        className="border border-[var(--border-strong)] bg-[var(--background-secondary)] p-5 md:p-7 space-y-5"
        style={{ borderRadius: 'var(--radius-panel)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="font-mono text-[11px] font-semibold tracking-[0.14em] uppercase text-[var(--foreground-muted)]">
            09. DESIGN SYSTEM / DNA, TOKENS & WCAG AUDIT LAB
          </p>
          <CraftSignalStripes width={96} height={12} />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end">
          <div className="lg:col-span-8 space-y-2.5">
            <h1 className="font-display text-3xl sm:text-4xl md:text-[46px] font-bold tracking-[-0.03em] leading-[1.04] uppercase text-[var(--foreground-primary)]">
              CRAFT DESIGN DNA
            </h1>
            <p className="font-display text-base sm:text-lg font-bold tracking-[0.04em] uppercase text-[var(--accent-primary)]">
              THE UNIVERSAL WORKSPACE BRAIN — ONE WORKSPACE. ONE BRAIN.
            </p>
            <p className="text-sm leading-relaxed text-[var(--foreground-secondary)] max-w-2xl pt-0.5">
              Controlled Riot × Industrial Editorial × Intelligent Workshop. Live three-layer design tokens, dual-theme semantics, typographic hierarchy, geometry, motion, and programmatic WCAG AA contrast proofs powering every CRAFT screen.
            </p>
          </div>

          <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-[var(--border-default)] pt-4 lg:pt-0 lg:pl-6 space-y-2 font-mono text-xs text-[var(--foreground-secondary)]">
            <div className="flex items-center justify-between">
              <span className="text-[var(--foreground-muted)]">SPECIMEN MODULES</span>
              <span className="text-[var(--foreground-primary)] font-semibold">14</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--foreground-muted)]">WCAG AA AUDIT</span>
              <span className="text-[var(--status-success)] font-semibold">
                {PASSING_PAIRS}/{TOTAL_AUDITED_PAIRS.length} PASS
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--foreground-muted)]">ACTIVE THEME</span>
              <span className="text-[var(--foreground-primary)] font-semibold uppercase">
                {theme}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--foreground-muted)]">SPACING BASE</span>
              <span className="text-[var(--foreground-primary)] font-semibold">4px Grid</span>
            </div>
          </div>
        </div>

        {/* Interactive Controls & Section Jump Bar */}
        <div className="border-t border-[var(--border-default)] pt-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[var(--foreground-muted)]">
                <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                DENSITY:
              </span>
              <div className="inline-flex border border-[var(--border-default)] bg-[var(--background-primary)] p-0.5">
                {(['compact', 'comfortable', 'spacious'] as CraftDensityMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setDensity(mode)}
                    className={`px-2.5 py-1 text-xs font-medium cursor-pointer whitespace-nowrap ${
                      density === mode
                        ? 'bg-[var(--background-elevated)] text-[var(--foreground-primary)] font-semibold'
                        : 'text-[var(--foreground-muted)] hover:text-[var(--foreground-primary)]'
                    }`}
                  >
                    {densityProfiles[mode].label}
                  </button>
                ))}
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-[var(--foreground-secondary)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={reducedMotion}
                onChange={(e) => setReducedMotion(e.target.checked)}
                className="accent-[var(--accent-primary)]"
              />
              <span>Reduced Motion</span>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <nav aria-label="Design System Sections" className="flex flex-wrap items-center gap-3 text-xs font-medium text-[var(--foreground-secondary)]">
              {SECTION_LINKS.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  className="hover:text-[var(--accent-primary)] whitespace-nowrap"
                >
                  {link.label}
                </a>
              ))}
            </nav>

            {embedded && (
              <button
                type="button"
                onClick={toggleTheme}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-primary-on-fill)] text-xs font-semibold cursor-pointer whitespace-nowrap"
                style={{ borderRadius: 'var(--radius-control)' }}
              >
                {theme === 'dark' ? (
                  <>
                    <Sun className="h-3.5 w-3.5" />
                    Paper Light
                  </>
                ) : (
                  <>
                    <Moon className="h-3.5 w-3.5" />
                    Ink Dark
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Sections 01 - 03 */}
      <BrandAndColorSpecimens />

      {/* Sections 04 - 07 */}
      <TypographyAndSpacingSpecimens />

      {/* Sections 08 - 14 */}
      <ComponentsAndQualitySpecimens />

      {/* Quiet Editorial Colophon */}
      <footer className="border-t border-[var(--border-default)] pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <CraftMark variant="symbol" size={20} />
          <span className="font-mono text-xs text-[var(--foreground-secondary)]">
            CRAFT — THINK. CONNECT. CREATE. REMEMBER.
          </span>
        </div>
        <CraftSignalStripes width={64} height={10} />
      </footer>
    </div>
  );

  if (embedded) {
    return content;
  }

  return (
    <div className="craft-grain min-h-screen bg-[var(--background-primary)] text-[var(--foreground-primary)]">
      <header className="sticky top-0 z-30 border-b border-[var(--border-default)] bg-[var(--background-secondary)]/95 backdrop-blur-sm">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-8">
          <a href="#top" className="inline-flex items-center whitespace-nowrap shrink-0">
            <CraftMark variant="lockup" size={24} />
          </a>
          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex items-center gap-2 px-3.5 py-2 bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-primary-on-fill)] text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
            style={{ borderRadius: 'var(--radius-control)' }}
          >
            {theme === 'dark' ? (
              <>
                <Sun className="h-3.5 w-3.5" />
                Paper Light
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5" />
                Ink Dark
              </>
            )}
          </button>
        </div>
      </header>
      <main className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8 py-8">{content}</main>
    </div>
  );
}
