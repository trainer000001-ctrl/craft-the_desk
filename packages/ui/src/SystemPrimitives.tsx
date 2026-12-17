import React from 'react';
import { AlertTriangle, RotateCcw, WifiOff, X } from 'lucide-react';
import type { ToastItem } from '@craft/types';
import { getSafeHref } from '@craft/manifest';

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
  secondaryActionLabel,
  onSecondaryAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
}) {
  return (
    <div className="border border-dashed border-[var(--craft-border-strong)] bg-[var(--craft-surface)] px-6 py-10 text-left">
      <p className="font-mono text-[11px] tracking-[0.14em] text-[var(--craft-text-muted)]">
        EMPTY STATE
      </p>
      <h3 className="mt-2 font-display text-xl font-semibold text-[var(--craft-text)]">
        {title}
      </h3>
      <p className="mt-1.5 max-w-md text-sm leading-relaxed text-[var(--craft-text-secondary)]">
        {description}
      </p>
      {(actionLabel || secondaryActionLabel) && (
        <div className="mt-5 flex flex-wrap items-center gap-3">
          {actionLabel && onAction && (
            <button
              type="button"
              onClick={onAction}
              className="px-4 py-2 text-xs font-medium bg-[var(--craft-accent)] text-[var(--craft-accent-ink)] hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {actionLabel}
            </button>
          )}
          {secondaryActionLabel && onSecondaryAction && (
            <button
              type="button"
              onClick={onSecondaryAction}
              className="px-4 py-2 text-xs font-medium border border-[var(--craft-border-strong)] text-[var(--craft-text)] hover:bg-[var(--craft-surface-raised)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {secondaryActionLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function LoadingSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading workspace content">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-11 w-full bg-[var(--craft-surface-raised)] border border-[var(--craft-border)] animate-pulse"
        />
      ))}
    </div>
  );
}

export function ErrorBanner({
  message,
  onDismiss,
  onRetry,
}: {
  message: string;
  onDismiss?: () => void;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex items-start justify-between gap-4 border border-[var(--craft-danger)] bg-[var(--craft-surface-raised)] px-4 py-3 text-sm"
    >
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="h-4 w-4 text-[var(--craft-danger)] shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <p className="font-medium text-[var(--craft-text)]">Operation could not complete</p>
          <p className="mt-0.5 text-xs text-[var(--craft-text-secondary)]">{message}</p>
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium border border-[var(--craft-border-strong)] text-[var(--craft-text)] hover:bg-[var(--craft-surface-soft)] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry
          </button>
        )}
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss error"
            className="p-1 text-[var(--craft-text-secondary)] hover:text-[var(--craft-text)] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}

export function OfflineBanner() {
  return (
    <div
      role="status"
      className="flex items-center justify-between gap-3 border-b border-[var(--craft-border)] bg-[var(--craft-surface-soft)] px-4 py-2 text-xs text-[var(--craft-text)]"
    >
      <span className="inline-flex items-center gap-2">
        <WifiOff className="h-3.5 w-3.5 text-[var(--craft-warn)] shrink-0" aria-hidden="true" />
        Offline mode — local knowledge edits and captures are saved in your browser; external AI extraction resumes once reconnected.
      </span>
    </div>
  );
}

export function ToastStack({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;
  return (
    <div
      aria-live="polite"
      className="fixed bottom-16 md:bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2.5rem)]"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="flex items-center justify-between gap-3 border border-[var(--craft-border-strong)] bg-[var(--craft-surface-raised)] px-3.5 py-2.5 text-xs text-[var(--craft-text)] shadow-lg"
        >
          <span className="leading-snug">{toast.message}</span>
          <div className="flex items-center gap-2 shrink-0">
            {toast.undoAction && (
              <button
                type="button"
                onClick={() => {
                  toast.undoAction?.();
                  onDismiss(toast.id);
                }}
                className="font-mono font-medium text-[var(--craft-accent)] hover:underline cursor-pointer"
              >
                Undo
              </button>
            )}
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
              className="p-0.5 text-[var(--craft-text-muted)] hover:text-[var(--craft-text)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

export function Modal({
  open,
  title,
  subtitle,
  onClose,
  children,
  maxWidthClass = 'max-w-xl',
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidthClass?: string;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/65 p-4 pt-12 md:pt-20 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className={`w-full ${maxWidthClass} border border-[var(--craft-border-strong)] bg-[var(--craft-surface)] text-[var(--craft-text)] shadow-2xl`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[var(--craft-border)] px-5 py-4">
          <div>
            <h2 className="font-display text-lg font-semibold leading-tight text-[var(--craft-text)]">
              {title}
            </h2>
            {subtitle && (
              <p className="mt-1 text-xs text-[var(--craft-text-secondary)]">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="p-1.5 text-[var(--craft-text-secondary)] hover:text-[var(--craft-text)] hover:bg-[var(--craft-surface-raised)] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

/**
 * Safe React Markdown renderer (zero dangerouslySetInnerHTML).
 * Supports headings (## / ###), unordered lists, bold **text**, inline `code`,
 * [[wikilinks]] (with optional |Alias), and validated https links.
 */
function renderInline(
  text: string,
  options?: {
    onWikilinkClick?: (targetTitle: string) => void;
    resolvedTitles?: Set<string>;
  }
): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\[\[[^\]]+\]\]|\[[^\]]+\]\([^)]+\))/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-[var(--craft-text)]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={idx}
          className="font-mono text-[12px] bg-[var(--craft-surface-soft)] px-1.5 py-0.5 text-[var(--craft-text)]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    const wikiMatch = part.match(/^\[\[([^\]|]+)(?:\|([^\]]+))?\]\]$/);
    if (wikiMatch) {
      const targetTitle = wikiMatch[1].trim();
      const label = (wikiMatch[2] ?? targetTitle).trim();
      const isResolved = options?.resolvedTitles
        ? options.resolvedTitles.has(targetTitle.toLowerCase())
        : true;
      if (options?.onWikilinkClick) {
        return (
          <button
            key={idx}
            type="button"
            onClick={() => options.onWikilinkClick?.(targetTitle)}
            title={
              isResolved
                ? `Open Knowledge page "${targetTitle}"`
                : `Unresolved wikilink — click to create "${targetTitle}"`
            }
            className={`inline-flex items-center gap-0.5 font-mono text-[12px] px-1 py-0.25 border cursor-pointer transition-colors ${
              isResolved
                ? 'border-[var(--craft-accent)]/40 bg-[var(--craft-accent)]/10 text-[var(--craft-accent)] hover:bg-[var(--craft-accent)]/20'
                : 'border-dashed border-[var(--craft-warn)]/60 bg-[var(--craft-warn)]/10 text-[var(--craft-warn)] hover:bg-[var(--craft-warn)]/20'
            }`}
          >
            <span className="opacity-60">[[</span>
            <span>{label}</span>
            <span className="opacity-60">]]</span>
          </button>
        );
      }
      return (
        <span
          key={idx}
          className="font-mono text-[12px] px-1 py-0.25 border border-[var(--craft-border-strong)] bg-[var(--craft-surface-soft)] text-[var(--craft-accent)]"
        >
          [[{label}]]
        </span>
      );
    }
    const linkMatch = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (linkMatch) {
      const safe = getSafeHref(linkMatch[2]);
      if (safe) {
        return (
          <a
            key={idx}
            href={safe}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[var(--craft-accent)] underline underline-offset-2 hover:opacity-80"
          >
            {linkMatch[1]}
          </a>
        );
      }
      return <span key={idx}>{linkMatch[1]}</span>;
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export function MarkdownView({
  content,
  onWikilinkClick,
  resolvedTitles,
}: {
  content: string;
  onWikilinkClick?: (targetTitle: string) => void;
  resolvedTitles?: Set<string>;
}) {
  const inlineOpts = { onWikilinkClick, resolvedTitles };
  const lines = content.split('\n');
  const blocks: React.ReactNode[] = [];
  let listBuffer: string[] = [];

  const flushList = (keyPrefix: number) => {
    if (listBuffer.length === 0) return;
    blocks.push(
      <ul key={`ul-${keyPrefix}`} className="my-2.5 space-y-1.5 pl-4 list-disc text-sm leading-relaxed text-[var(--craft-text-secondary)]">
        {listBuffer.map((item, idx) => (
          <li key={idx}>{renderInline(item, inlineOpts)}</li>
        ))}
      </ul>
    );
    listBuffer = [];
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(idx);
      return;
    }
    if (line.startsWith('- ') || line.startsWith('* ')) {
      listBuffer.push(line.slice(2));
      return;
    }
    flushList(idx);
    if (line.startsWith('### ')) {
      blocks.push(
        <h4
          key={idx}
          className="mt-5 mb-2 font-display text-sm font-semibold tracking-tight text-[var(--craft-text)]"
        >
          {line.slice(4)}
        </h4>
      );
    } else if (line.startsWith('## ')) {
      blocks.push(
        <h3
          key={idx}
          className="mt-6 mb-2 font-display text-base font-semibold tracking-tight text-[var(--craft-text)] border-b border-[var(--craft-border)] pb-1.5"
        >
          {line.slice(3)}
        </h3>
      );
    } else {
      blocks.push(
        <p key={idx} className="my-2.5 text-sm leading-[1.65] text-[var(--craft-text-secondary)]">
          {renderInline(line, inlineOpts)}
        </p>
      );
    }
  });
  flushList(lines.length);

  return <div className="max-w-[70ch]">{blocks}</div>;
}
