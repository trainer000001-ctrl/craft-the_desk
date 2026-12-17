/**
 * CRAFT Brand Identity & Graphic Motifs
 * Modular beveled interlocking C-mark inspired by industrial workshop geometry.
 * Zero brain, lightbulb, robot, or AI sparkle clichés.
 */

export type CraftMarkVariant =
  | 'lockup'
  | 'symbol'
  | 'monochrome'
  | 'app-icon'
  | 'favicon';

interface CraftMarkProps {
  compact?: boolean;
  variant?: CraftMarkVariant;
  size?: number;
  className?: string;
}

/**
 * Modular interlocking geometric C symbol:
 * Three structural segments (upper girder, spine block, lower girder)
 * joined by chamfered workshop corners and a Signal Orange registration key.
 */
export function CraftSymbolSvg({
  size = 28,
  monochrome = false,
  onDarkTile = false,
}: {
  size?: number;
  monochrome?: boolean;
  onDarkTile?: boolean;
}) {
  const primaryFill = monochrome
    ? 'currentColor'
    : 'var(--accent-primary)';
  const secondaryFill = monochrome
    ? 'currentColor'
    : onDarkTile
      ? 'var(--primitive-cream)'
      : 'var(--foreground-primary)';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      {/* Top chamfered modular girder */}
      <polygon points="10.5,3.5 27,3.5 27,10.5 13,10.5 10.5,8" fill={primaryFill} />
      {/* Structural left vertical spine with angled bevels */}
      <polygon points="4.5,9.5 11,4.5 11,27.5 4.5,22.5" fill={primaryFill} />
      {/* Bottom chamfered modular girder */}
      <polygon points="10.5,24 13,21.5 27,21.5 27,28.5 10.5,28.5" fill={primaryFill} />
      {/* Subtle architectural corner keystone on top-right arm */}
      <rect
        x="22.5"
        y="3.5"
        width="4.5"
        height="4.5"
        fill={secondaryFill}
        fillOpacity={monochrome ? 0.55 : 0.9}
      />
    </svg>
  );
}

export function CraftMark({
  compact = false,
  variant,
  size = 26,
  className = '',
}: CraftMarkProps) {
  const resolvedVariant: CraftMarkVariant = variant ?? (compact ? 'symbol' : 'lockup');

  if (resolvedVariant === 'app-icon') {
    return (
      <span
        className={`inline-flex items-center justify-center border border-[var(--border-strong)] bg-[var(--background-secondary)] select-none ${className}`}
        style={{
          width: size,
          height: size,
          borderRadius: 'var(--radius-overlay)',
        }}
        aria-label="CRAFT App Icon"
      >
        <CraftSymbolSvg size={Math.round(size * 0.64)} />
      </span>
    );
  }

  if (resolvedVariant === 'favicon') {
    return (
      <span
        className={`inline-flex items-center justify-center bg-[var(--primitive-ink-950)] border border-[var(--border-default)] select-none ${className}`}
        style={{
          width: size,
          height: size,
          borderRadius: 'var(--radius-control)',
        }}
        aria-label="CRAFT Favicon"
      >
        <CraftSymbolSvg size={Math.round(size * 0.72)} onDarkTile />
      </span>
    );
  }

  if (resolvedVariant === 'symbol') {
    return (
      <span className={`inline-flex items-center select-none ${className}`}>
        <CraftSymbolSvg size={size} />
      </span>
    );
  }

  if (resolvedVariant === 'monochrome') {
    return (
      <span
        className={`inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0 text-[var(--foreground-primary)] ${className}`}
      >
        <CraftSymbolSvg size={size} monochrome />
        <span className="font-display font-bold tracking-[0.16em] uppercase leading-none text-current" style={{ fontSize: Math.round(size * 0.72) }}>
          CRAFT
        </span>
      </span>
    );
  }

  // Default primary lockup
  return (
    <span
      className={`inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0 ${className}`}
    >
      <CraftSymbolSvg size={size} />
      <span
        className="font-display font-bold tracking-[0.16em] uppercase text-[var(--accent-primary)] leading-none"
        style={{ fontSize: Math.round(size * 0.72) }}
      >
        CRAFT
      </span>
    </span>
  );
}

/**
 * Signature CRAFT diagonal Signal Orange industrial stripe motif.
 */
export function CraftSignalStripes({
  width = 84,
  height = 14,
  className = '',
}: {
  width?: number;
  height?: number;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block craft-signal-stripes shrink-0 ${className}`}
      style={{ width, height, borderRadius: 'var(--radius-subtle)' }}
    />
  );
}

/**
 * Editorial numbered section header rule (industrial workshop motif).
 */
export function CraftSectionHeader({
  index,
  kicker,
  title,
  description,
  rightSlot,
}: {
  index: string;
  kicker: string;
  title: string;
  description?: string;
  rightSlot?: React.ReactNode;
}) {
  return (
    <div className="border-b border-[var(--border-default)] pb-4 flex flex-col md:flex-row md:items-end justify-between gap-3">
      <div className="min-w-0">
        <div className="flex items-center gap-2.5 font-mono text-[11px] font-semibold tracking-[0.14em] uppercase text-[var(--foreground-muted)]">
          <span className="text-[var(--accent-primary)]">{index}</span>
          <span aria-hidden="true">/</span>
          <span>{kicker}</span>
        </div>
        <h2 className="mt-1.5 font-display text-2xl md:text-[28px] font-bold tracking-tight leading-tight text-[var(--foreground-primary)]">
          {title}
        </h2>
        {description && (
          <p className="mt-1.5 text-sm text-[var(--foreground-secondary)] max-w-2xl leading-relaxed">
            {description}
          </p>
        )}
      </div>
      {rightSlot && <div className="shrink-0">{rightSlot}</div>}
    </div>
  );
}
