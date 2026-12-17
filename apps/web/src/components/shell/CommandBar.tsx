import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bot,
  Command,
  Menu,
  Plus,
  Search,
  Send,
  X,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { searchWorkspace, type HybridRetrievalHit } from '@craft/core';
import { SIDEBAR_SCREEN_MANIFESTS } from '@craft/manifest';
import type { NavSection } from '@craft/types';

const NAV_COMMANDS: Array<{ id: NavSection; label: string; hint: string }> =
  SIDEBAR_SCREEN_MANIFESTS.map((screen) => ({
    id: screen.id,
    label: `${screen.index} · Go to ${screen.label}`,
    hint: screen.commandHint,
  }));

export function CommandBar() {
  const {
    activeWorkspace,
    navigate,
    setMobileNavOpen,
    commandPaletteOpen,
    setCommandPaletteOpen,
    setCaptureModalOpen,
    activeAiRequests,
    isOnline,
    realtimeStatus,
    askCraftBrain,
  } = useWorkspace();

  const [query, setQuery] = useState('');
  const [paletteMode, setPaletteMode] = useState<'search' | 'ask'>('search');
  const [askQuestion, setAskQuestion] = useState('');
  const [askLoading, setAskLoading] = useState(false);
  const [askResult, setAskResult] = useState<{
    answer?: string;
    hits?: HybridRetrievalHit[];
    error?: string;
  } | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (commandPaletteOpen) {
      window.setTimeout(() => inputRef.current?.focus(), 30);
    } else {
      setQuery('');
    }
  }, [commandPaletteOpen]);

  const searchHits = useMemo(
    () => searchWorkspace(activeWorkspace, query),
    [activeWorkspace, query]
  );

  const filteredNav = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return NAV_COMMANDS;
    return NAV_COMMANDS.filter(
      (c) => c.label.toLowerCase().includes(q) || c.hint.toLowerCase().includes(q)
    );
  }, [query]);

  const pendingApprovals = activeWorkspace.agentApprovals.filter(
    (a) => a.status === 'pending'
  ).length;

  const handleAskSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = askQuestion.trim() || query.trim();
    if (!q) return;
    setAskQuestion(q);
    setAskLoading(true);
    setAskResult(null);
    const res = await askCraftBrain(q);
    setAskResult(res);
    setAskLoading(false);
  };

  return (
    <>
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 md:gap-6 border-b border-[var(--craft-border)] bg-[var(--craft-bg)]/95 backdrop-blur-sm px-4 lg:px-6 shrink-0">
        {/* Left: Mobile menu + Universal Command Search Trigger */}
        <div className="flex flex-1 items-center gap-3 min-w-0 max-w-2xl">
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            aria-label="Open navigation menu"
            className="lg:hidden p-2 border border-[var(--craft-border)] text-[var(--craft-text)] hover:bg-[var(--craft-surface)] cursor-pointer shrink-0"
          >
            <Menu className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              setPaletteMode('search');
              setCommandPaletteOpen(true);
            }}
            aria-label="Open global command bar"
            className="flex flex-1 items-center justify-between gap-3 h-10 px-3.5 border border-[var(--craft-border)] bg-[var(--craft-surface)] hover:border-[var(--craft-border-strong)] text-left cursor-pointer min-w-0"
          >
            <span className="flex items-center gap-2.5 min-w-0 text-xs sm:text-[13px] text-[var(--craft-text-muted)]">
              <Search className="h-3.5 w-3.5 shrink-0 text-[var(--craft-text-secondary)]" />
              <span className="truncate">
                Search anything, ask your brain, or run a command...
              </span>
            </span>
            <kbd className="hidden sm:inline-flex items-center gap-0.5 font-mono text-[10px] text-[var(--craft-text-muted)] border border-[var(--craft-border)] px-1.5 py-0.5 shrink-0">
              <Command className="h-2.5 w-2.5" />K
            </kbd>
          </button>
        </div>

        {/* Right: Context state, Agent indicator, Quick Capture */}
        <div className="flex items-center gap-3 shrink-0">
          <span className="hidden xl:inline-flex items-center gap-2 font-mono text-[11px] text-[var(--craft-text-muted)] whitespace-nowrap">
            <span>{activeWorkspace.code}</span>
            <span aria-hidden="true">/</span>
            <span className={realtimeStatus === 'live' && isOnline ? 'text-[var(--craft-lime)]' : undefined}>
              {!isOnline ? 'Offline' : realtimeStatus === 'live' ? 'SSE Live' : 'Syncing'}
            </span>
          </span>

          <button
            type="button"
            onClick={() => navigate('agents')}
            aria-label={`Agents workspace: ${pendingApprovals} pending approvals`}
            className="hidden sm:inline-flex items-center gap-2 px-2.5 py-1.5 border border-[var(--craft-border)] bg-[var(--craft-surface)] hover:border-[var(--craft-border-strong)] text-xs text-[var(--craft-text-secondary)] hover:text-[var(--craft-text)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Bot
              className={`h-3.5 w-3.5 ${
                activeAiRequests > 0
                  ? 'text-[var(--craft-lime)] animate-pulse'
                  : pendingApprovals > 0
                    ? 'text-[var(--craft-accent)]'
                    : 'text-[var(--craft-text-muted)]'
              }`}
            />
            <span className="font-mono text-[11px]">
              {activeAiRequests > 0
                ? 'Agent running'
                : pendingApprovals > 0
                  ? `${pendingApprovals} to review`
                  : `${activeWorkspace.agents.length} agents`}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setCaptureModalOpen(true)}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 bg-[var(--craft-accent)] text-[var(--craft-accent-ink)] text-xs font-semibold hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Capture</span>
          </button>
        </div>
      </header>

      {/* Global Command Palette Modal (Cmd/Ctrl + K) */}
      {commandPaletteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 p-4 pt-14 md:pt-20"
          role="dialog"
          aria-modal="true"
          aria-label="Global Command Palette"
          onClick={() => setCommandPaletteOpen(false)}
        >
          <div
            className="w-full max-w-2xl border border-[var(--craft-border-strong)] bg-[var(--craft-surface)] text-[var(--craft-text)] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Mode switch + Search Input */}
            <div className="flex items-center gap-2 border-b border-[var(--craft-border)] px-4 py-3">
              <Search className="h-4 w-4 text-[var(--craft-accent)] shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={paletteMode === 'search' ? query : askQuestion}
                onChange={(e) =>
                  paletteMode === 'search'
                    ? setQuery(e.target.value)
                    : setAskQuestion(e.target.value)
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && paletteMode === 'ask') {
                    void handleAskSubmit(e);
                  }
                }}
                placeholder={
                  paletteMode === 'search'
                    ? 'Search knowledge, projects, sources, or jump to a screen...'
                    : 'Ask CRAFT a question grounded in this workspace...'
                }
                aria-label="Command palette search or question input"
                className="flex-1 bg-transparent text-sm text-[var(--craft-text)] placeholder:text-[var(--craft-text-muted)] focus:outline-none"
              />
              <div className="flex items-center gap-1 border border-[var(--craft-border)] p-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setPaletteMode('search')}
                  className={`px-2.5 py-1 text-[11px] font-medium cursor-pointer whitespace-nowrap ${
                    paletteMode === 'search'
                      ? 'bg-[var(--craft-surface-raised)] text-[var(--craft-text)]'
                      : 'text-[var(--craft-text-muted)] hover:text-[var(--craft-text)]'
                  }`}
                >
                  Search
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPaletteMode('ask');
                    if (query && !askQuestion) setAskQuestion(query);
                  }}
                  className={`px-2.5 py-1 text-[11px] font-medium cursor-pointer whitespace-nowrap ${
                    paletteMode === 'ask'
                      ? 'bg-[var(--craft-accent)] text-[var(--craft-accent-ink)]'
                      : 'text-[var(--craft-text-muted)] hover:text-[var(--craft-text)]'
                  }`}
                >
                  Ask CRAFT
                </button>
              </div>
              <button
                type="button"
                onClick={() => setCommandPaletteOpen(false)}
                aria-label="Close command palette"
                className="p-1 text-[var(--craft-text-muted)] hover:text-[var(--craft-text)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {paletteMode === 'search' ? (
              <div className="max-h-[420px] overflow-y-auto divide-y divide-[var(--craft-border)]">
                {/* Quick Actions */}
                <div className="p-3">
                  <p className="px-2 pb-1.5 font-mono text-[10px] tracking-[0.12em] text-[var(--craft-text-muted)]">
                    ACTIONS
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setCommandPaletteOpen(false);
                        setCaptureModalOpen(true);
                      }}
                      className="flex items-center justify-between px-2.5 py-2 text-xs text-left bg-[var(--craft-surface-raised)] border border-[var(--craft-border)] hover:border-[var(--craft-accent)] cursor-pointer"
                    >
                      <span className="font-medium text-[var(--craft-text)]">Quick Capture Note / URL</span>
                      <span className="font-mono text-[10px] text-[var(--craft-text-muted)]">Cmd+N</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPaletteMode('ask');
                        if (query) setAskQuestion(query);
                      }}
                      className="flex items-center justify-between px-2.5 py-2 text-xs text-left bg-[var(--craft-surface-raised)] border border-[var(--craft-border)] hover:border-[var(--craft-accent)] cursor-pointer"
                    >
                      <span className="font-medium text-[var(--craft-text)]">
                        Ask CRAFT about "{query || 'this workspace'}"
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 text-[var(--craft-accent)]" />
                    </button>
                  </div>
                </div>

                {/* Search Results */}
                {query.trim() && (
                  <div className="p-3">
                    <p className="px-2 pb-1.5 font-mono text-[10px] tracking-[0.12em] text-[var(--craft-text-muted)]">
                      MATCHES ({searchHits.length})
                    </p>
                    {searchHits.length === 0 ? (
                      <p className="px-2 py-4 text-xs text-[var(--craft-text-muted)]">
                        No direct matches in {activeWorkspace.name}. Switch to Ask CRAFT to synthesize across notes.
                      </p>
                    ) : (
                      <div className="space-y-1">
                        {searchHits.map((hit) => (
                          <button
                            key={`${hit.kind}-${hit.id}`}
                            type="button"
                            onClick={() => {
                              setCommandPaletteOpen(false);
                              if (hit.kind === 'knowledge') {
                                navigate('knowledge_detail', { knowledgeId: hit.id });
                              } else if (hit.kind === 'project') {
                                navigate('projects', { projectId: hit.id });
                              } else if (hit.kind === 'inbox') {
                                navigate('inbox', { inboxId: hit.id });
                              } else {
                                navigate('sources');
                              }
                            }}
                            className="flex w-full items-start justify-between gap-3 px-2.5 py-2 text-left hover:bg-[var(--craft-surface-raised)] cursor-pointer"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-medium text-[var(--craft-text)] truncate">
                                {hit.title}
                              </p>
                              <p className="text-[11px] text-[var(--craft-text-muted)] truncate mt-0.5">
                                {hit.snippet}
                              </p>
                            </div>
                            <span className="font-mono text-[10px] text-[var(--craft-text-secondary)] shrink-0 mt-0.5">
                              {hit.subtitle}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Navigation */}
                <div className="p-3">
                  <p className="px-2 pb-1.5 font-mono text-[10px] tracking-[0.12em] text-[var(--craft-text-muted)]">
                    NAVIGATE
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                    {filteredNav.map((nav) => (
                      <button
                        key={nav.id}
                        type="button"
                        onClick={() => {
                          setCommandPaletteOpen(false);
                          navigate(nav.id);
                        }}
                        className="flex items-center justify-between px-2.5 py-2 text-left text-xs hover:bg-[var(--craft-surface-raised)] cursor-pointer"
                      >
                        <span className="font-medium text-[var(--craft-text)]">{nav.label}</span>
                        <span className="text-[11px] text-[var(--craft-text-muted)]">{nav.hint}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-4 space-y-4">
                <form onSubmit={handleAskSubmit} className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={askLoading || !askQuestion.trim()}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[var(--craft-accent)] text-[var(--craft-accent-ink)] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {askLoading ? 'Synthesizing...' : 'Run Grounded Query'}
                  </button>
                  <span className="font-mono text-[11px] text-[var(--craft-text-muted)]">
                    Reads {activeWorkspace.knowledge.length} pages · {activeWorkspace.projects.length} projects · {activeWorkspace.sources.length} sources
                  </span>
                </form>

                {askResult?.error && (
                  <div className="border border-[var(--craft-danger)] bg-[var(--craft-surface-raised)] p-3 text-xs text-[var(--craft-text-secondary)]">
                    {askResult.error}
                  </div>
                )}

                {askResult?.answer && (
                  <div className="border border-[var(--craft-border-strong)] bg-[var(--craft-surface-raised)] p-4 space-y-3">
                    <p className="font-mono text-[10px] tracking-[0.12em] text-[var(--craft-lime)]">
                      CRAFT HYBRID RETRIEVAL SYNTHESIS
                    </p>
                    <p className="text-sm leading-relaxed text-[var(--craft-text)] whitespace-pre-wrap">
                      {askResult.answer}
                    </p>
                    {askResult.hits && askResult.hits.length > 0 && (
                      <div className="border-t border-[var(--craft-border)] pt-2.5 space-y-1.5">
                        <p className="font-mono text-[10px] tracking-[0.12em] text-[var(--craft-text-muted)]">
                          GROUNDED CONTEXT HITS ({askResult.hits.length})
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {askResult.hits.slice(0, 6).map((hit) => (
                            <button
                              key={`${hit.kind}-${hit.id}`}
                              type="button"
                              onClick={() => {
                                setCommandPaletteOpen(false);
                                if (hit.kind === 'knowledge') {
                                  navigate('knowledge_detail', { knowledgeId: hit.id });
                                } else if (hit.kind === 'project') {
                                  navigate('projects', { projectId: hit.id });
                                } else {
                                  navigate('sources');
                                }
                              }}
                              className="inline-flex items-center gap-1.5 border border-[var(--craft-border)] bg-[var(--craft-bg)] px-2 py-1 text-[11px] text-[var(--craft-text-secondary)] hover:border-[var(--craft-accent)] hover:text-[var(--craft-text)] cursor-pointer"
                            >
                              <span className="font-mono text-[10px] text-[var(--craft-accent)] uppercase">
                                {hit.kind}
                              </span>
                              <span className="truncate max-w-[180px]">{hit.title}</span>
                              {hit.graphBoost > 0 && (
                                <span className="font-mono text-[9px] text-[var(--craft-lime)]">
                                  +graph
                                </span>
                              )}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
