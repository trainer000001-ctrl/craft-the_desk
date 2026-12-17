import { useState } from 'react';
import { Columns2, Rows3 } from 'lucide-react';

export interface DiffLineView {
  type: 'context' | 'add' | 'remove';
  content: string;
  beforeLine: number | null;
  afterLine: number | null;
}

export interface SideBySideDiffRowView {
  leftLine: number | null;
  leftText: string;
  leftType: 'context' | 'remove' | 'empty';
  rightLine: number | null;
  rightText: string;
  rightType: 'context' | 'add' | 'empty';
}

export interface MarkdownDiffViewerProps {
  lines: DiffLineView[];
  sideBySideRows: SideBySideDiffRowView[];
  additions: number;
  deletions: number;
  beforeLabel?: string;
  afterLabel?: string;
  defaultMode?: 'split' | 'unified';
}

export function MarkdownDiffViewer({
  lines,
  sideBySideRows,
  additions,
  deletions,
  beforeLabel = 'Current Canonical',
  afterLabel = 'Proposed Revision',
  defaultMode = 'split',
}: MarkdownDiffViewerProps) {
  const [mode, setMode] = useState<'split' | 'unified'>(defaultMode);

  return (
    <div className="border border-[var(--craft-border)] bg-[var(--craft-bg)] overflow-hidden">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--craft-border)] bg-[var(--craft-surface)] px-3 py-2">
        <div className="flex items-center gap-2.5 font-mono text-[11px] tabular-nums">
          <span className="text-[var(--craft-text-muted)]">MARKDOWN DIFF</span>
          <span aria-hidden="true" className="text-[var(--craft-border-strong)]">·</span>
          <span className="text-[var(--craft-lime)] font-semibold">+{additions} added</span>
          <span aria-hidden="true" className="text-[var(--craft-border-strong)]">·</span>
          <span className="text-[var(--craft-danger)] font-semibold">-{deletions} removed</span>
        </div>

        <div
          role="tablist"
          aria-label="Diff layout mode"
          className="inline-flex border border-[var(--craft-border)] bg-[var(--craft-bg)] p-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'split'}
            onClick={() => setMode('split')}
            className={`inline-flex items-center gap-1 px-2 py-1 font-mono text-[10px] whitespace-nowrap cursor-pointer ${
              mode === 'split'
                ? 'bg-[var(--craft-surface-raised)] text-[var(--craft-text)] font-semibold'
                : 'text-[var(--craft-text-muted)] hover:text-[var(--craft-text)]'
            }`}
          >
            <Columns2 className="h-3 w-3" aria-hidden="true" />
            Side-by-Side
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'unified'}
            onClick={() => setMode('unified')}
            className={`inline-flex items-center gap-1 px-2 py-1 font-mono text-[10px] whitespace-nowrap cursor-pointer ${
              mode === 'unified'
                ? 'bg-[var(--craft-surface-raised)] text-[var(--craft-text)] font-semibold'
                : 'text-[var(--craft-text-muted)] hover:text-[var(--craft-text)]'
            }`}
          >
            <Rows3 className="h-3 w-3" aria-hidden="true" />
            Unified
          </button>
        </div>
      </div>

      {/* Diff Body */}
      <div className="max-h-80 overflow-y-auto font-mono text-[11px] leading-relaxed">
        {mode === 'split' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[var(--craft-border)]">
            {/* Left header + rows rendered paired */}
            <div className="min-w-0">
              <div className="border-b border-[var(--craft-border)] bg-[var(--craft-surface-raised)] px-3 py-1.5 text-[10px] text-[var(--craft-text-muted)]">
                {beforeLabel}
              </div>
              {sideBySideRows.map((row, idx) => (
                <div
                  key={`l-${idx}`}
                  className={`flex items-start gap-2 px-2.5 py-0.5 border-b border-[var(--craft-border)]/30 ${
                    row.leftType === 'remove'
                      ? 'bg-[var(--craft-danger)]/15 text-[var(--craft-text)]'
                      : row.leftType === 'empty'
                        ? 'bg-[var(--craft-surface)]/40 text-transparent select-none'
                        : 'text-[var(--craft-text-secondary)]'
                  }`}
                >
                  <span className="w-7 shrink-0 text-right tabular-nums text-[10px] text-[var(--craft-text-muted)] select-none">
                    {row.leftLine ?? ''}
                  </span>
                  <span
                    className={`w-3 shrink-0 font-bold select-none ${
                      row.leftType === 'remove' ? 'text-[var(--craft-danger)]' : 'text-transparent'
                    }`}
                  >
                    {row.leftType === 'remove' ? '-' : ' '}
                  </span>
                  <span className="whitespace-pre-wrap break-words min-w-0 flex-1">
                    {row.leftText || '\u00A0'}
                  </span>
                </div>
              ))}
            </div>

            <div className="min-w-0">
              <div className="border-b border-[var(--craft-border)] bg-[var(--craft-surface-raised)] px-3 py-1.5 text-[10px] text-[var(--craft-text-muted)]">
                {afterLabel}
              </div>
              {sideBySideRows.map((row, idx) => (
                <div
                  key={`r-${idx}`}
                  className={`flex items-start gap-2 px-2.5 py-0.5 border-b border-[var(--craft-border)]/30 ${
                    row.rightType === 'add'
                      ? 'bg-[var(--craft-lime)]/15 text-[var(--craft-text)]'
                      : row.rightType === 'empty'
                        ? 'bg-[var(--craft-surface)]/40 text-transparent select-none'
                        : 'text-[var(--craft-text-secondary)]'
                  }`}
                >
                  <span className="w-7 shrink-0 text-right tabular-nums text-[10px] text-[var(--craft-text-muted)] select-none">
                    {row.rightLine ?? ''}
                  </span>
                  <span
                    className={`w-3 shrink-0 font-bold select-none ${
                      row.rightType === 'add' ? 'text-[var(--craft-lime)]' : 'text-transparent'
                    }`}
                  >
                    {row.rightType === 'add' ? '+' : ' '}
                  </span>
                  <span className="whitespace-pre-wrap break-words min-w-0 flex-1">
                    {row.rightText || '\u00A0'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div>
            {lines.map((line, idx) => (
              <div
                key={`u-${idx}`}
                className={`flex items-start gap-2 px-3 py-0.5 border-b border-[var(--craft-border)]/30 ${
                  line.type === 'add'
                    ? 'bg-[var(--craft-lime)]/15 text-[var(--craft-text)]'
                    : line.type === 'remove'
                      ? 'bg-[var(--craft-danger)]/15 text-[var(--craft-text)]'
                      : 'text-[var(--craft-text-secondary)]'
                }`}
              >
                <span className="w-7 shrink-0 text-right tabular-nums text-[10px] text-[var(--craft-text-muted)] select-none">
                  {line.beforeLine ?? ''}
                </span>
                <span className="w-7 shrink-0 text-right tabular-nums text-[10px] text-[var(--craft-text-muted)] select-none">
                  {line.afterLine ?? ''}
                </span>
                <span
                  className={`w-3 shrink-0 font-bold select-none ${
                    line.type === 'add'
                      ? 'text-[var(--craft-lime)]'
                      : line.type === 'remove'
                        ? 'text-[var(--craft-danger)]'
                        : 'text-[var(--craft-text-muted)]'
                  }`}
                >
                  {line.type === 'add' ? '+' : line.type === 'remove' ? '-' : ' '}
                </span>
                <span className="whitespace-pre-wrap break-words min-w-0 flex-1">
                  {line.content || '\u00A0'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
