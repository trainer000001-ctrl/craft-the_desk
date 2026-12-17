import React, { useMemo, useRef, useState } from 'react';
import { Link2, Plus } from 'lucide-react';

export interface WikilinkCandidate {
  id: string;
  title: string;
  category: string;
  tags?: string[];
}

export interface WikilinkMarkdownEditorProps {
  value: string;
  onChange: (nextValue: string) => void;
  candidates: WikilinkCandidate[];
  onQuickCreatePage?: (title: string) => void;
  placeholder?: string;
  rows?: number;
  ariaLabel?: string;
}

function detectOpenWikilink(text: string, caret: number): { query: string; start: number; end: number } | null {
  if (caret < 2 || caret > text.length) return null;
  const prefix = text.slice(0, caret);
  const openIdx = prefix.lastIndexOf('[[');
  if (openIdx === -1) return null;
  const frag = prefix.slice(openIdx + 2);
  if (frag.includes(']]') || frag.includes('\n')) return null;
  return { query: frag, start: openIdx, end: caret };
}

export function WikilinkMarkdownEditor({
  value,
  onChange,
  candidates,
  onQuickCreatePage,
  placeholder = 'Write canonical Markdown... Type [[ to link Knowledge pages.',
  rows = 11,
  ariaLabel = 'Edit canonical Markdown content',
}: WikilinkMarkdownEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [caret, setCaret] = useState(0);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [dismissedAt, setDismissedAt] = useState<number | null>(null);

  const activeQuery = useMemo(() => {
    const detected = detectOpenWikilink(value, caret);
    if (!detected) return null;
    if (dismissedAt === detected.start) return null;
    return detected;
  }, [value, caret, dismissedAt]);

  const matches = useMemo(() => {
    if (!activeQuery) return [];
    const q = activeQuery.query.trim().toLowerCase();
    return candidates
      .filter((c) => {
        if (!q) return true;
        return (
          c.title.toLowerCase().includes(q) ||
          c.category.toLowerCase().includes(q) ||
          (c.tags ?? []).some((t) => t.toLowerCase().includes(q))
        );
      })
      .slice(0, 7);
  }, [activeQuery, candidates]);

  const hasExactMatch = useMemo(() => {
    if (!activeQuery || !activeQuery.query.trim()) return true;
    const norm = activeQuery.query.trim().toLowerCase();
    return candidates.some((c) => c.title.trim().toLowerCase() === norm);
  }, [activeQuery, candidates]);

  const insertWikilink = (title: string) => {
    if (!activeQuery) return;
    const inserted = `[[${title}]]`;
    const next = value.slice(0, activeQuery.start) + inserted + value.slice(activeQuery.end);
    const nextCaret = activeQuery.start + inserted.length;
    onChange(next);
    setCaret(nextCaret);
    setSelectedIndex(0);
    setDismissedAt(null);
    window.requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(nextCaret, nextCaret);
      }
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (!activeQuery) return;
    const totalOptions = matches.length + (!hasExactMatch && onQuickCreatePage ? 1 : 0);
    if (totalOptions === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % totalOptions);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + totalOptions) % totalOptions);
    } else if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault();
      if (selectedIndex < matches.length) {
        insertWikilink(matches[selectedIndex].title);
      } else if (!hasExactMatch && onQuickCreatePage && activeQuery.query.trim()) {
        const newTitle = activeQuery.query.trim();
        onQuickCreatePage(newTitle);
        insertWikilink(newTitle);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setDismissedAt(activeQuery.start);
    }
  };

  return (
    <div className="relative space-y-1.5">
      <textarea
        ref={textareaRef}
        rows={rows}
        value={value}
        placeholder={placeholder}
        aria-label={ariaLabel}
        onChange={(e) => {
          onChange(e.target.value);
          setCaret(e.target.selectionStart ?? e.target.value.length);
          setSelectedIndex(0);
          setDismissedAt(null);
        }}
        onClick={(e) => setCaret((e.target as HTMLTextAreaElement).selectionStart ?? 0)}
        onKeyUp={(e) => setCaret((e.target as HTMLTextAreaElement).selectionStart ?? 0)}
        onKeyDown={handleKeyDown}
        className="w-full border border-[var(--craft-border-strong)] bg-[var(--craft-bg)] p-3 font-mono text-xs leading-relaxed text-[var(--craft-text)] focus:border-[var(--craft-accent)] focus:outline-none"
      />

      <div className="flex items-center justify-between font-mono text-[10px] text-[var(--craft-text-muted)]">
        <span>Tip: Type [[ to link any Knowledge page and auto-sync Graph edges.</span>
        <span className="tabular-nums">{value.split('\n').length} lines</span>
      </div>

      {activeQuery && (matches.length > 0 || (!hasExactMatch && onQuickCreatePage && activeQuery.query.trim())) && (
        <div
          role="listbox"
          aria-label="Wikilink page suggestions"
          className="border border-[var(--craft-accent)] bg-[var(--craft-surface-raised)] shadow-lg divide-y divide-[var(--craft-border)]"
        >
          <div className="px-3 py-1.5 font-mono text-[10px] text-[var(--craft-accent)] flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5">
              <Link2 className="h-3 w-3" aria-hidden="true" />
              LINK KNOWLEDGE PAGE {activeQuery.query ? `· "${activeQuery.query}"` : ''}
            </span>
            <span className="text-[var(--craft-text-muted)]">↑↓ Navigate · Enter Select</span>
          </div>

          {matches.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              role="option"
              aria-selected={selectedIndex === idx}
              onMouseDown={(e) => {
                e.preventDefault();
                insertWikilink(item.title);
              }}
              className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 cursor-pointer ${
                selectedIndex === idx
                  ? 'bg-[var(--craft-accent)]/15 text-[var(--craft-text)]'
                  : 'text-[var(--craft-text-secondary)] hover:bg-[var(--craft-surface)]'
              }`}
            >
              <span className="font-medium text-[var(--craft-text)] truncate">{item.title}</span>
              <span className="font-mono text-[10px] text-[var(--craft-text-muted)] shrink-0">
                {item.category}
              </span>
            </button>
          ))}

          {!hasExactMatch && onQuickCreatePage && activeQuery.query.trim() && (
            <button
              type="button"
              role="option"
              aria-selected={selectedIndex === matches.length}
              onMouseDown={(e) => {
                e.preventDefault();
                const title = activeQuery.query.trim();
                onQuickCreatePage(title);
                insertWikilink(title);
              }}
              className={`w-full px-3 py-2 text-left text-xs flex items-center gap-1.5 cursor-pointer ${
                selectedIndex === matches.length
                  ? 'bg-[var(--craft-accent)]/15 text-[var(--craft-accent)] font-semibold'
                  : 'text-[var(--craft-accent)] hover:bg-[var(--craft-surface)]'
              }`}
            >
              <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Create & link new page &ldquo;{activeQuery.query.trim()}&rdquo;
            </button>
          )}
        </div>
      )}
    </div>
  );
}
