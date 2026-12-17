import React, { useState } from 'react';
import {
  Activity,
  BookOpen,
  Bot,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Database,
  FolderKanban,
  Inbox,
  LayoutGrid,
  Library,
  Moon,
  Network,
  Palette,
  RotateCcw,
  ShieldCheck,
  Star,
  Sun,
  X,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import type { CraftRole, NavSection } from '@craft/types';
import {
  SIDEBAR_SCREEN_MANIFESTS,
  type ScreenManifest,
} from '@craft/manifest';
import { CraftMark } from '@craft/ui';

const NAV_ICONS: Record<NavSection, React.ComponentType<{ className?: string }>> = {
  desk: LayoutGrid,
  inbox: Inbox,
  knowledge: BookOpen,
  knowledge_detail: BookOpen,
  projects: FolderKanban,
  graph: Network,
  sources: Library,
  agents: Bot,
  activity: Activity,
  collections: Database,
  design: Palette,
};

export function AppSidebar() {
  const {
    workspaces,
    activeWorkspace,
    switchWorkspace,
    resetActiveWorkspaceToSeed,
    section,
    navigate,
    sidebarCollapsed,
    setSidebarCollapsed,
    mobileNavOpen,
    setMobileNavOpen,
    theme,
    toggleTheme,
    collectionCount,
    activeRole,
    setActiveRole,
    activeApiKeyToken,
    authUser,
    hasRegisteredUsers,
    setAuthModalOpen,
  } = useWorkspace();

  const [wsDropdownOpen, setWsDropdownOpen] = useState(false);

  const inboxCount = activeWorkspace.inbox.length;
  const pendingApprovalsCount = activeWorkspace.agentApprovals.filter(
    (a) => a.status === 'pending'
  ).length;
  const favorites = activeWorkspace.knowledge.filter((k) => k.favorite).slice(0, 4);
  const recents = activeWorkspace.recentIds.slice(0, 3);

  const getCounter = (screen: ScreenManifest): number | null => {
    if (screen.badgeSource === 'inbox_pending' && inboxCount > 0) return inboxCount;
    if (screen.badgeSource === 'agent_approvals' && pendingApprovalsCount > 0) {
      return pendingApprovalsCount;
    }
    if (screen.badgeSource === 'collections_count') return collectionCount;
    return null;
  };

  const renderSidebarBody = (collapsed: boolean) => (
    <div className="flex h-full flex-col bg-[var(--craft-surface)] border-r border-[var(--craft-border)] select-none">
      {/* Top: Identity + Collapse toggle */}
      <div className="flex h-16 items-center justify-between px-3.5 border-b border-[var(--craft-border)] shrink-0">
        <button
          type="button"
          onClick={() => navigate('desk')}
          className="text-left focus-visible:outline-none cursor-pointer"
          aria-label="CRAFT Home — The Desk"
        >
          <CraftMark compact={collapsed} />
        </button>
        <button
          type="button"
          onClick={() => setSidebarCollapsed(!collapsed)}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden lg:inline-flex p-1.5 text-[var(--craft-text-muted)] hover:text-[var(--craft-text)] hover:bg-[var(--craft-surface-raised)] cursor-pointer"
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 text-[var(--craft-text-secondary)] hover:text-[var(--craft-text)] cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Workspace Switcher */}
      {!collapsed && (
        <div className="relative px-3 py-2.5 border-b border-[var(--craft-border)]">
          <button
            type="button"
            onClick={() => setWsDropdownOpen((prev) => !prev)}
            aria-expanded={wsDropdownOpen}
            aria-label="Switch workspace"
            className="flex w-full items-center justify-between gap-2 px-2.5 py-2 text-left bg-[var(--craft-surface-raised)] border border-[var(--craft-border)] hover:border-[var(--craft-border-strong)] cursor-pointer"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] font-medium text-[var(--craft-accent)]">
                  {activeWorkspace.code}
                </span>
                <span className="truncate text-xs font-semibold text-[var(--craft-text)]">
                  {activeWorkspace.name}
                </span>
              </div>
              <p className="truncate text-[11px] text-[var(--craft-text-muted)] mt-0.5">
                {activeWorkspace.descriptor}
              </p>
            </div>
            <ChevronDown className="h-3.5 w-3.5 text-[var(--craft-text-muted)] shrink-0" />
          </button>

          {wsDropdownOpen && (
            <div
              role="menu"
              className="absolute left-3 right-3 top-[calc(100%-4px)] z-30 border border-[var(--craft-border-strong)] bg-[var(--craft-surface-raised)] shadow-xl"
            >
              {workspaces.map((ws) => {
                const isCurrent = ws.id === activeWorkspace.id;
                return (
                  <button
                    key={ws.id}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      switchWorkspace(ws.id);
                      setWsDropdownOpen(false);
                    }}
                    className={`flex w-full items-center justify-between px-3 py-2.5 text-left text-xs border-b last:border-b-0 border-[var(--craft-border)] cursor-pointer ${
                      isCurrent
                        ? 'bg-[var(--craft-surface-soft)] text-[var(--craft-text)] font-semibold'
                        : 'text-[var(--craft-text-secondary)] hover:bg-[var(--craft-surface-soft)] hover:text-[var(--craft-text)]'
                    }`}
                  >
                    <span className="truncate">
                      <span className="font-mono text-[10px] text-[var(--craft-accent)] mr-2">
                        {ws.code}
                      </span>
                      {ws.name}
                    </span>
                    <span className="font-mono text-[10px] text-[var(--craft-text-muted)] shrink-0">
                      {ws.knowledge.length}p
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Main Navigation Instrument Stack (Manifest-Driven) */}
      <nav aria-label="Primary workspace navigation" className="flex-1 overflow-y-auto px-2 py-3 space-y-0.5">
        {SIDEBAR_SCREEN_MANIFESTS.map((item) => {
          const Icon = NAV_ICONS[item.id];
          const isActive =
            section === item.id ||
            (item.id === 'knowledge' && section === 'knowledge_detail');
          const counter = getCounter(item);

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate(item.id)}
              title={collapsed ? `${item.index}. ${item.label}` : undefined}
              aria-current={isActive ? 'page' : undefined}
              className={`group flex w-full items-center justify-between gap-2 px-2.5 py-2 text-left text-[13px] cursor-pointer ${
                isActive
                  ? 'bg-[var(--craft-surface-raised)] text-[var(--craft-text)] font-semibold border border-[var(--craft-border-strong)]'
                  : 'text-[var(--craft-text-secondary)] hover:text-[var(--craft-text)] hover:bg-[var(--craft-surface-raised)]/60 border border-transparent'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                {!collapsed && (
                  <span
                    className={`font-mono text-[10px] w-4 shrink-0 tabular-nums ${
                      isActive ? 'text-[var(--craft-accent)] font-semibold' : 'text-[var(--craft-text-muted)]'
                    }`}
                  >
                    {item.index}
                  </span>
                )}
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive ? 'text-[var(--craft-accent)]' : 'text-[var(--craft-text-muted)] group-hover:text-[var(--craft-text)]'
                  }`}
                />
                {!collapsed && <span className="truncate whitespace-nowrap">{item.label}</span>}
              </span>
              {!collapsed && counter !== null && (
                <span
                  className={`font-mono text-[11px] font-medium tabular-nums shrink-0 ${
                    item.id === 'agents'
                      ? 'text-[var(--craft-accent)]'
                      : item.id === 'collections'
                        ? 'text-[var(--craft-text-muted)]'
                        : 'text-[var(--craft-lime)]'
                  }`}
                >
                  {counter}
                </span>
              )}
            </button>
          );
        })}

        {/* Favorites & Recently Opened */}
        {!collapsed && favorites.length > 0 && (
          <div className="pt-5 px-2">
            <p className="font-mono text-[10px] tracking-[0.12em] text-[var(--craft-text-muted)] mb-1.5">
              FAVORITES
            </p>
            <div className="space-y-0.5">
              {favorites.map((fav) => (
                <button
                  key={fav.id}
                  type="button"
                  onClick={() => navigate('knowledge_detail', { knowledgeId: fav.id })}
                  className="flex w-full items-center gap-2 px-1.5 py-1.5 text-left text-xs text-[var(--craft-text-secondary)] hover:text-[var(--craft-text)] hover:bg-[var(--craft-surface-raised)]/60 cursor-pointer"
                >
                  <Star className="h-3 w-3 text-[var(--craft-accent)] shrink-0" />
                  <span className="truncate">{fav.title}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {!collapsed && recents.length > 0 && (
          <div className="pt-4 px-2">
            <p className="font-mono text-[10px] tracking-[0.12em] text-[var(--craft-text-muted)] mb-1.5">
              RECENTLY OPENED
            </p>
            <div className="space-y-0.5">
              {recents.map((rec) => (
                <button
                  key={`${rec.type}-${rec.id}`}
                  type="button"
                  onClick={() => {
                    if (rec.type === 'knowledge') navigate('knowledge_detail', { knowledgeId: rec.id });
                    else if (rec.type === 'project') navigate('projects', { projectId: rec.id });
                    else navigate('sources');
                  }}
                  className="flex w-full items-center gap-2 px-1.5 py-1.5 text-left text-xs text-[var(--craft-text-secondary)] hover:text-[var(--craft-text)] hover:bg-[var(--craft-surface-raised)]/60 cursor-pointer"
                >
                  <Clock className="h-3 w-3 text-[var(--craft-text-muted)] shrink-0" />
                  <span className="truncate">{rec.title}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </nav>

      {/* Bottom Controls: Theme + Seed Reset + Profile */}
      <div className="border-t border-[var(--craft-border)] px-3 py-2.5 space-y-2 shrink-0">
        <div className={`flex items-center ${collapsed ? 'flex-col gap-2' : 'justify-between gap-2'}`}>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to Archival Paper light mode' : 'Switch to Industrial Dark mode'}
            className="inline-flex items-center gap-2 px-2 py-1.5 text-xs text-[var(--craft-text-secondary)] hover:text-[var(--craft-text)] hover:bg-[var(--craft-surface-raised)] cursor-pointer whitespace-nowrap"
          >
            {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            {!collapsed && <span>{theme === 'dark' ? 'Paper Light' : 'Ink Dark'}</span>}
          </button>

          {!collapsed && (
            <button
              type="button"
              onClick={resetActiveWorkspaceToSeed}
              title="Reset current workspace to initial seed data"
              aria-label="Reset workspace seed data"
              className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-mono text-[var(--craft-text-muted)] hover:text-[var(--craft-text)] hover:bg-[var(--craft-surface-raised)] cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          )}
        </div>

        {!collapsed && (
          <div className="border-t border-[var(--craft-border)] pt-2 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                aria-label={authUser ? 'Manage signed-in account' : 'Open Account or Claim Owner'}
                className="flex items-center gap-2 min-w-0 text-left hover:opacity-90 cursor-pointer"
              >
                <span className="inline-flex h-6 w-6 items-center justify-center bg-[var(--craft-paper)] text-[var(--craft-paper-text)] font-mono text-[11px] font-semibold shrink-0">
                  {authUser
                    ? authUser.displayName
                        .split(' ')
                        .map((part) => part[0])
                        .join('')
                        .slice(0, 2)
                        .toUpperCase()
                    : 'EV'}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-[var(--craft-text)] flex items-center gap-1">
                    <span className="truncate">{authUser ? authUser.displayName : 'Elena Vance'}</span>
                    {authUser && <ShieldCheck className="h-3 w-3 text-[var(--craft-lime)] shrink-0" />}
                  </p>
                  <p className="truncate font-mono text-[10px] text-[var(--craft-text-muted)]">
                    {activeApiKeyToken
                      ? 'API Key Auth'
                      : authUser
                        ? `Session · ${authUser.role}`
                        : hasRegisteredUsers
                          ? 'Preview · Sign In'
                          : 'Claim Owner'}
                  </p>
                </div>
              </button>
              <select
                aria-label="Active workspace policy role"
                value={activeRole}
                disabled={Boolean(activeApiKeyToken || authUser)}
                onChange={(e) => setActiveRole(e.target.value as CraftRole)}
                className="border border-[var(--craft-border)] bg-[var(--craft-bg)] px-1.5 py-1 font-mono text-[10px] uppercase text-[var(--craft-accent)] disabled:opacity-50 cursor-pointer"
              >
                <option value="owner">Owner</option>
                <option value="editor">Editor</option>
                <option value="agent">Agent</option>
                <option value="viewer">Viewer</option>
              </select>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar (232px expanded / 64px collapsed) */}
      <aside
        className={`hidden lg:block shrink-0 transition-[width] duration-200 ${
          sidebarCollapsed ? 'w-16' : 'w-[232px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderSidebarBody(sidebarCollapsed)}</div>
      </aside>

      {/* Tablet / Mobile Drawer */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden bg-black/60"
          onClick={() => setMobileNavOpen(false)}
        >
          <div className="w-[260px] h-full" onClick={(e) => e.stopPropagation()}>
            {renderSidebarBody(false)}
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation Bar (compact <= 56px height, well under 15% cap) */}
      <nav
        aria-label="Mobile quick navigation"
        className="fixed bottom-0 inset-x-0 z-40 flex lg:hidden h-14 items-center justify-around border-t border-[var(--craft-border)] bg-[var(--craft-surface)] px-1"
      >
        {[
          { id: 'desk' as NavSection, label: 'Desk', icon: LayoutGrid },
          { id: 'inbox' as NavSection, label: 'Inbox', icon: Inbox },
          { id: 'knowledge' as NavSection, label: 'Knowledge', icon: BookOpen },
          { id: 'graph' as NavSection, label: 'Graph', icon: Network },
          { id: 'agents' as NavSection, label: 'Agents', icon: Bot },
        ].map((item) => {
          const Icon = item.icon;
          const active =
            section === item.id ||
            (item.id === 'knowledge' && section === 'knowledge_detail');
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1.5 text-[11px] min-w-[54px] cursor-pointer ${
                active ? 'text-[var(--craft-accent)] font-semibold' : 'text-[var(--craft-text-secondary)]'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
