import React from 'react';
import type { ScreenManifest } from '@craft/manifest';

export function ManifestScreenHeader({
  screen,
  kicker,
  actions,
}: {
  screen: ScreenManifest;
  kicker?: string;
  actions?: React.ReactNode;
}) {
  return (
    <header className="flex flex-col gap-3 border-b border-[var(--craft-border)] pb-5 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        <p className="font-mono text-[11px] tracking-[0.14em] text-[var(--craft-text-muted)]">
          {kicker ?? `${screen.index} / ${screen.label.toUpperCase()}`}
        </p>
        <h1 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--craft-text)] text-balance">
          {screen.headline}
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-[var(--craft-text-secondary)]">
          {screen.subtitle}
        </p>
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>
      )}
    </header>
  );
}
