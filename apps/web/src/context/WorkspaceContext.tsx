import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useCraftTheme } from '@craft/design-tokens';
import { ALL_COLLECTION_MANIFESTS } from '@craft/manifest';
import {
  addProjectDecision,
  applyAgentApproval,
  compileInboxItem,
  computeContentHash,
  createInboxEntry,
  findMissingWikilinkEdges,
  slugify,
  toggleProjectTask,
  type HybridRetrievalHit,
} from '@craft/core';
import type {
  ActivityEvent,
  AgentApproval,
  AgentProfile,
  AgentRun,
  AuthUserRecord,
  CraftRole,
  EdgeRelationType,
  GraphEdge,
  InboxItem,
  InspectorTarget,
  KnowledgeCategory,
  KnowledgeItem,
  MultiAgentPipelineResult,
  NavSection,
  ProjectDecision,
  ProjectItem,
  RealtimeEvent,
  SourceItem,
  SourceType,
  ToastItem,
  VaultExportBundle,
  WorkspaceData,
} from '@craft/types';

export type { ToastItem };

const STORAGE_KEY = 'craft_workspaces_v2';

const EMPTY_BOOTSTRAP_WORKSPACE: WorkspaceData = {
  id: 'ws-foundry',
  code: 'FND',
  name: 'Foundry Lab',
  descriptor: 'Connecting to CRAFT MikroORM workspace...',
  knowledge: [],
  projects: [],
  sources: [],
  inbox: [],
  edges: [],
  agents: [],
  agentRuns: [],
  agentApprovals: [],
  activity: [],
  recentIds: [],
};

const COLLECTION_TO_WORKSPACE_KEY: Record<
  string,
  | 'knowledge'
  | 'projects'
  | 'sources'
  | 'inbox'
  | 'edges'
  | 'agents'
  | 'agentRuns'
  | 'agentApprovals'
  | 'activity'
> = {
  knowledge: 'knowledge',
  projects: 'projects',
  sources: 'sources',
  inbox: 'inbox',
  edges: 'edges',
  agents: 'agents',
  agent_runs: 'agentRuns',
  agent_approvals: 'agentApprovals',
  activity: 'activity',
};

function upsertById<T extends { id: string }>(items: T[], record: T): T[] {
  const idx = items.findIndex((i) => i.id === record.id);
  if (idx >= 0) {
    const copy = [...items];
    copy[idx] = { ...copy[idx], ...record };
    return copy;
  }
  return [record, ...items];
}

interface WorkspaceContextValue {
  workspaces: WorkspaceData[];
  activeWorkspace: WorkspaceData;
  isHydrated: boolean;
  refreshWorkspacesFromDb: () => Promise<void>;
  switchWorkspace: (id: string) => void;
  resetActiveWorkspaceToSeed: () => void;

  // Policy Role, Local MikroORM Session Auth (In-Memory Only) & Realtime SSE
  activeRole: CraftRole;
  setActiveRole: (role: CraftRole) => void;
  activeApiKeyToken: string | null;
  setActiveApiKeyToken: (token: string | null) => void;
  authUser: AuthUserRecord | null;
  authSessionToken: string | null;
  hasRegisteredUsers: boolean;
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  registerAccount: (input: { email: string; displayName: string; password: string }) => Promise<{ ok: boolean; error?: string }>;
  loginAccount: (input: { email: string; password: string }) => Promise<{ ok: boolean; error?: string }>;
  logoutAccount: () => Promise<void>;
  realtimeStatus: 'connecting' | 'live' | 'reconnecting';
  lastRealtimeEvent: RealtimeEvent | null;
  collectionCount: number;
  refreshCollectionCount: () => Promise<void>;
  craftFetch: (input: string, init?: RequestInit) => Promise<Response>;

  // Navigation & UI Shell
  section: NavSection;
  navigate: (section: NavSection, opts?: { knowledgeId?: string; projectId?: string; graphFocusId?: string; inboxId?: string }) => void;
  activeKnowledgeId: string | null;
  activeProjectId: string | null;
  activeGraphFocusId: string | null;
  activeInboxId: string | null;
  setActiveInboxId: (id: string | null) => void;
  setActiveProjectId: (id: string | null) => void;
  setActiveGraphFocusId: (id: string | null) => void;

  sidebarCollapsed: boolean;
  setSidebarCollapsed: (v: boolean) => void;
  mobileNavOpen: boolean;
  setMobileNavOpen: (v: boolean) => void;

  inspector: InspectorTarget | null;
  openInspector: (target: InspectorTarget | null) => void;

  commandPaletteOpen: boolean;
  setCommandPaletteOpen: (v: boolean) => void;
  captureModalOpen: boolean;
  setCaptureModalOpen: (v: boolean) => void;

  theme: 'dark' | 'light';
  toggleTheme: () => void;

  // Network & AI status
  isOnline: boolean;
  aiAvailable: boolean | null;
  activeAiRequests: number;
  lastError: string | null;
  clearError: () => void;

  // Toasts
  toasts: ToastItem[];
  pushToast: (message: string, tone?: ToastItem['tone'], undoAction?: () => void) => void;
  dismissToast: (id: string) => void;

  // Mutations (granular collection API + policy enforcement + rollback)
  captureToInbox: (rawInput: string, options?: { fileName?: string; runAiExtraction?: boolean }) => Promise<string | null>;
  captureMultimodalFile: (file: File, promptHint?: string) => Promise<string | null>;
  captureVoiceAudio: (blob: Blob) => Promise<{ transcript?: string; error?: string }>;
  captureLiveUrl: (url: string) => Promise<string | null>;
  runInboxAiExtraction: (inboxId: string) => Promise<void>;
  approveInboxItem: (inboxId: string, overrides?: { title?: string; category?: KnowledgeCategory; mergeIntoKnowledgeId?: string }) => void;
  batchApproveInbox: (inboxIds: string[]) => void;
  rejectInboxItem: (inboxId: string) => void;

  createKnowledgePage: (input: { title: string; category: KnowledgeCategory; summary: string; content: string; tags: string[] }) => string;
  updateKnowledgePage: (id: string, patch: { title?: string; content?: string; summary?: string; verifiedStatus?: KnowledgeItem['verifiedStatus']; favorite?: boolean; versionNote?: string }) => void;
  rollbackKnowledgeVersion: (pageId: string, versionId: string) => void;
  toggleFavoriteKnowledge: (id: string) => void;
  addKnowledgeClaim: (knowledgeId: string, statement: string, status: 'verified' | 'claim', sourceId?: string) => void;

  createSourceItem: (input: { title: string; type: SourceType; origin: string; rawContent: string }) => string;
  createProject: (input: { name: string; code: string; description: string; goal: string }) => string;
  toggleTask: (projectId: string, taskId: string) => void;
  addTask: (projectId: string, title: string, assignee: string) => void;
  recordDecision: (projectId: string, decision: Omit<ProjectDecision, 'id' | 'date'>) => void;

  createGraphLink: (sourceId: string, targetId: string, relation: EdgeRelationType, evidenceNote: string) => void;

  handleAgentApproval: (approvalId: string, decision: 'approved' | 'rejected', editedAfterSnapshot?: string) => void;
  triggerAgentRun: (agentId: string, focusQuery?: string) => Promise<void>;
  runMultiAgentPlaybook: (focusQuery: string) => Promise<MultiAgentPipelineResult | null>;
  reindexSemanticVectors: () => Promise<{ indexed: number; total: number } | null>;
  exportMarkdownVault: () => Promise<void>;
  importMarkdownVault: (files: Array<{ path: string; markdown: string }>) => Promise<number>;
  connectDefaultAgent: () => void;
  askCraftBrain: (question: string) => Promise<{ answer?: string; hits?: HybridRetrievalHit[]; usedSemanticVectors?: boolean; error?: string }>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

function loadInitialWorkspaces(): WorkspaceData[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [EMPTY_BOOTSTRAP_WORKSPACE];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0 && parsed[0]?.id) {
      return parsed;
    }
  } catch {
    // Fallback to empty shell until /api/workspaces hydrates
  }
  return [EMPTY_BOOTSTRAP_WORKSPACE];
}

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [workspaces, setWorkspaces] = useState<WorkspaceData[]>(loadInitialWorkspaces);
  const [isHydrated, setIsHydrated] = useState<boolean>(() => {
    const initial = loadInitialWorkspaces();
    return initial[0]?.knowledge.length > 0;
  });
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>(() => {
    const list = loadInitialWorkspaces();
    return list[0]?.id ?? 'ws-foundry';
  });

  // Policy Role & In-Memory Auth/API Key Tokens (NEVER persisted to localStorage)
  const [activeRole, setActiveRole] = useState<CraftRole>('owner');
  const [activeApiKeyToken, setActiveApiKeyToken] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<AuthUserRecord | null>(null);
  const [authSessionToken, setAuthSessionToken] = useState<string | null>(null);
  const [hasRegisteredUsers, setHasRegisteredUsers] = useState<boolean>(false);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [realtimeStatus, setRealtimeStatus] = useState<'connecting' | 'live' | 'reconnecting'>('connecting');
  const [lastRealtimeEvent, setLastRealtimeEvent] = useState<RealtimeEvent | null>(null);
  const [collectionCount, setCollectionCount] = useState<number>(ALL_COLLECTION_MANIFESTS.length);

  const [section, setSection] = useState<NavSection>('desk');
  const [activeKnowledgeId, setActiveKnowledgeId] = useState<string | null>(null);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [activeGraphFocusId, setActiveGraphFocusId] = useState<string | null>(null);
  const [activeInboxId, setActiveInboxId] = useState<string | null>(null);

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [inspector, setInspector] = useState<InspectorTarget | null>(null);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [captureModalOpen, setCaptureModalOpen] = useState(false);

  const { theme, toggleTheme } = useCraftTheme();

  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [aiAvailable, setAiAvailable] = useState<boolean | null>(null);
  const [activeAiRequests, setActiveAiRequests] = useState(0);
  const [lastError, setLastError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const activeWorkspaceRef = useRef<WorkspaceData>(EMPTY_BOOTSTRAP_WORKSPACE);
  const activeWorkspace = useMemo(() => {
    const found = workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0];
    activeWorkspaceRef.current = found;
    return found;
  }, [workspaces, activeWorkspaceId]);

  const craftFetch = useCallback(
    (input: string, init?: RequestInit) => {
      const headers = new Headers(init?.headers ?? {});
      if (activeApiKeyToken && activeApiKeyToken.trim()) {
        headers.set('Authorization', `Bearer ${activeApiKeyToken.trim()}`);
      } else if (authSessionToken && authSessionToken.trim()) {
        headers.set('Authorization', `Bearer ${authSessionToken.trim()}`);
      } else {
        headers.set('X-Craft-Role', activeRole);
        headers.set('X-Craft-Actor', activeRole === 'owner' ? 'You' : `Role:${activeRole}`);
      }
      return fetch(input, { ...init, headers });
    },
    [activeRole, activeApiKeyToken, authSessionToken]
  );

  const pushToast = useCallback(
    (message: string, tone: ToastItem['tone'] = 'neutral', undoAction?: () => void) => {
      const id = `tst-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, tone, undoAction }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, undoAction ? 6500 : 4000);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Cache workspaces locally once hydrated for offline resilience
  useEffect(() => {
    if (!isHydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(workspaces));
    } catch {
      // ignore storage quota errors
    }
  }, [workspaces, isHydrated]);

  const refreshWorkspacesFromDb = useCallback(async () => {
    try {
      const res = await craftFetch('/api/workspaces');
      if (!res.ok) return;
      const data = await res.json();
      if (!data || !Array.isArray(data.workspaces) || data.workspaces.length === 0) {
        return;
      }
      setWorkspaces(data.workspaces);
      setActiveWorkspaceId((current) =>
        data.workspaces.some((w: WorkspaceData) => w.id === current)
          ? current
          : data.workspaces[0].id
      );
      setIsHydrated(true);
    } catch {
      setIsHydrated(true);
    }
  }, [craftFetch]);

  const refreshCollectionCount = useCallback(async () => {
    try {
      const res = await craftFetch(
        `/api/collections?workspaceId=${encodeURIComponent(activeWorkspaceId)}`
      );
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.collections)) {
        setCollectionCount(data.collections.length);
      }
    } catch {
      // ignore offline
    }
  }, [craftFetch, activeWorkspaceId]);

  // Network listeners + MikroORM file SQLite hydration + health check
  useEffect(() => {
    let active = true;
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    void refreshWorkspacesFromDb();
    void refreshCollectionCount();

    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data && typeof data.aiReady === 'boolean') {
          setAiAvailable(data.aiReady);
        }
      })
      .catch(() => {
        if (active) setAiAvailable(false);
      });

    fetch('/api/auth/me')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data && typeof data.hasRegisteredUsers === 'boolean') {
          setHasRegisteredUsers(data.hasRegisteredUsers);
        }
      })
      .catch(() => {
        // ignore offline
      });

    return () => {
      active = false;
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [refreshWorkspacesFromDb, refreshCollectionCount]);

  const registerAccount = useCallback(
    async (input: { email: string; displayName: string; password: string }) => {
      try {
        const res = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          return { ok: false, error: data.error || 'Registration failed.' };
        }
        const user = data.user as AuthUserRecord;
        const token = data.sessionToken as string;
        setAuthUser(user);
        setAuthSessionToken(token);
        setActiveRole(user.role);
        setHasRegisteredUsers(true);
        setAuthModalOpen(false);
        pushToast(
          user.role === 'owner'
            ? `Signed in as ${user.displayName} (Workspace Owner claimed).`
            : `Signed in as ${user.displayName} (${user.role}).`,
          'success'
        );
        return { ok: true };
      } catch {
        return { ok: false, error: 'Network error during registration.' };
      }
    },
    [pushToast]
  );

  const loginAccount = useCallback(
    async (input: { email: string; password: string }) => {
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          return { ok: false, error: data.error || 'Invalid email or password.' };
        }
        const user = data.user as AuthUserRecord;
        const token = data.sessionToken as string;
        setAuthUser(user);
        setAuthSessionToken(token);
        setActiveRole(user.role);
        setHasRegisteredUsers(true);
        setAuthModalOpen(false);
        pushToast(`Signed in as ${user.displayName} (${user.role}).`, 'success');
        return { ok: true };
      } catch {
        return { ok: false, error: 'Network error during sign-in.' };
      }
    },
    [pushToast]
  );

  const logoutAccount = useCallback(async () => {
    try {
      if (authSessionToken) {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${authSessionToken}` },
        });
      }
    } catch {
      // ignore offline
    }
    setAuthUser(null);
    setAuthSessionToken(null);
    pushToast('Signed out of local session (preview mode active).', 'neutral');
  }, [authSessionToken, pushToast]);

  // Server-Authoritative Realtime SSE Subscription
  useEffect(() => {
    if (typeof EventSource === 'undefined') return;
    setRealtimeStatus('connecting');
    const es = new EventSource(
      `/api/realtime?workspaceId=${encodeURIComponent(activeWorkspaceId)}`
    );

    const handleConnected = () => {
      setRealtimeStatus('live');
    };

    const handleRealtimePayload = (raw: string) => {
      try {
        const event = JSON.parse(raw) as RealtimeEvent;
        setLastRealtimeEvent(event);

        if (event.type === 'db.reset') {
          void refreshWorkspacesFromDb();
          void refreshCollectionCount();
          return;
        }
        if (
          event.type === 'collection.created' ||
          event.type === 'collection.updated' ||
          event.type === 'collection.deleted'
        ) {
          void refreshCollectionCount();
          return;
        }

        const wsKey = COLLECTION_TO_WORKSPACE_KEY[event.collection];
        if (!wsKey) return;
        const targetWsId = event.workspaceId ?? activeWorkspaceId;

        setWorkspaces((prev) =>
          prev.map((ws) => {
            if (ws.id !== targetWsId) return ws;
            if (event.type === 'record.deleted' && event.recordId) {
              return {
                ...ws,
                [wsKey]: (ws[wsKey] as Array<{ id: string }>).filter(
                  (item) => item.id !== event.recordId
                ),
              };
            }
            if (
              (event.type === 'record.created' || event.type === 'record.updated') &&
              event.record &&
              typeof event.record.id === 'string'
            ) {
              return {
                ...ws,
                [wsKey]: upsertById(
                  ws[wsKey] as Array<{ id: string }>,
                  event.record as unknown as { id: string }
                ),
              };
            }
            return ws;
          })
        );
      } catch {
        // Ignore malformed frames
      }
    };

    es.addEventListener('connected', handleConnected);
    es.addEventListener('craft', (e: Event) => {
      const msg = e as MessageEvent;
      if (typeof msg.data === 'string') handleRealtimePayload(msg.data);
    });
    es.onmessage = (e) => {
      if (typeof e.data === 'string') handleRealtimePayload(e.data);
    };
    es.onopen = () => setRealtimeStatus('live');
    es.onerror = () => setRealtimeStatus('reconnecting');

    return () => {
      es.close();
    };
  }, [activeWorkspaceId, refreshWorkspacesFromDb, refreshCollectionCount]);

  // Global keyboard shortcuts: Cmd/Ctrl+K, Cmd/Ctrl+N, Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'n') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
          e.preventDefault();
          setCaptureModalOpen(true);
        }
      } else if (e.key === 'Escape') {
        setCommandPaletteOpen(false);
        setCaptureModalOpen(false);
        setMobileNavOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  /**
   * Local optimistic updater without firing monolithic PUT /api/workspaces/:id.
   * Individual actions follow up with granular /api/collections/:name/records calls.
   */
  const patchLocalWorkspace = useCallback(
    (updater: (ws: WorkspaceData) => WorkspaceData) => {
      setWorkspaces((prev) =>
        prev.map((ws) => (ws.id === activeWorkspaceId ? updater(ws) : ws))
      );
    },
    [activeWorkspaceId]
  );

  /**
   * Granular collection API persistence helper with automatic rollback on 400/401/403 policy rejection.
   */
  const syncGranularOps = useCallback(
    async (
      ops: Array<{
        method: 'POST' | 'PATCH' | 'DELETE';
        collection: string;
        recordId?: string;
        data?: Record<string, unknown>;
      }>,
      rollbackSnapshot?: WorkspaceData
    ): Promise<boolean> => {
      for (const op of ops) {
        try {
          const base = `/api/collections/${encodeURIComponent(op.collection)}/records`;
          let url = base;
          let init: RequestInit = { method: op.method };

          if (op.method === 'POST') {
            init = {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                workspaceId: activeWorkspaceId,
                data: op.data ?? {},
              }),
            };
          } else if (op.method === 'PATCH' && op.recordId) {
            url = `${base}/${encodeURIComponent(op.recordId)}`;
            init = {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                workspaceId: activeWorkspaceId,
                data: op.data ?? {},
              }),
            };
          } else if (op.method === 'DELETE' && op.recordId) {
            url = `${base}/${encodeURIComponent(op.recordId)}?workspaceId=${encodeURIComponent(activeWorkspaceId)}`;
            init = { method: 'DELETE' };
          }

          const res = await craftFetch(url, init);
          if (!res.ok) {
            const payload = await res.json().catch(() => ({}));
            const errMsg =
              payload.error || `Policy or validation error (${res.status}) on "${op.collection}".`;
            if (rollbackSnapshot) {
              setWorkspaces((prev) =>
                prev.map((w) => (w.id === rollbackSnapshot.id ? rollbackSnapshot : w))
              );
            }
            setLastError(errMsg);
            pushToast(errMsg, 'warn');
            return false;
          }
        } catch {
          // Offline mode: local cache retains optimistic changes
          return false;
        }
      }
      return true;
    },
    [activeWorkspaceId, craftFetch, pushToast]
  );

  const recordRecent = useCallback(
    (entry: { type: 'knowledge' | 'project' | 'source'; id: string; title: string }) => {
      patchLocalWorkspace((ws) => ({
        ...ws,
        recentIds: [
          entry,
          ...ws.recentIds.filter((r) => !(r.type === entry.type && r.id === entry.id)),
        ].slice(0, 6),
      }));
    },
    [patchLocalWorkspace]
  );

  const navigate = useCallback(
    (
      nextSection: NavSection,
      opts?: { knowledgeId?: string; projectId?: string; graphFocusId?: string; inboxId?: string }
    ) => {
      setSection(nextSection);
      setMobileNavOpen(false);
      if (opts?.knowledgeId) {
        setActiveKnowledgeId(opts.knowledgeId);
        const page = activeWorkspaceRef.current.knowledge.find((k) => k.id === opts.knowledgeId);
        if (page) recordRecent({ type: 'knowledge', id: page.id, title: page.title });
      }
      if (opts?.projectId) {
        setActiveProjectId(opts.projectId);
        const proj = activeWorkspaceRef.current.projects.find((p) => p.id === opts.projectId);
        if (proj) recordRecent({ type: 'project', id: proj.id, title: proj.name });
      }
      if (opts?.graphFocusId) {
        setActiveGraphFocusId(opts.graphFocusId);
      }
      if (opts?.inboxId) {
        setActiveInboxId(opts.inboxId);
      }
    },
    [recordRecent]
  );

  const switchWorkspace = useCallback((id: string) => {
    setActiveWorkspaceId(id);
    setActiveKnowledgeId(null);
    setActiveProjectId(null);
    setActiveGraphFocusId(null);
    setActiveInboxId(null);
    setInspector(null);
    setSection('desk');
  }, []);

  const resetActiveWorkspaceToSeed = useCallback(() => {
    void craftFetch(`/api/workspaces/${encodeURIComponent(activeWorkspaceId)}/reset`, {
      method: 'POST',
    })
      .then(async (r) => {
        const data = await r.json().catch(() => ({}));
        if (!r.ok) {
          const msg = data.error || 'Could not restore workspace from MikroORM seed.';
          setLastError(msg);
          pushToast(msg, 'warn');
          return;
        }
        const restored: WorkspaceData | undefined = data?.workspace;
        if (!restored) return;
        setWorkspaces((prev) => prev.map((w) => (w.id === activeWorkspaceId ? restored : w)));
        setInspector(null);
        pushToast(`Workspace "${restored.name}" restored from MikroORM fake-db seed.`, 'neutral');
      })
      .catch(() => {
        pushToast('Offline: unable to reach MikroORM server for seed reset.', 'warn');
      });
  }, [activeWorkspaceId, craftFetch, pushToast]);

  const runInboxAiExtraction = useCallback(
    async (inboxId: string) => {
      const target = activeWorkspaceRef.current.inbox.find((i) => i.id === inboxId);
      if (!target) return;

      patchLocalWorkspace((ws) => ({
        ...ws,
        inbox: ws.inbox.map((i) =>
          i.id === inboxId ? { ...i, status: 'processing', errorMessage: undefined } : i
        ),
      }));

      setActiveAiRequests((c) => c + 1);
      try {
        const res = await craftFetch('/api/ai/extract', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            content: target.rawContent,
            sourceType: target.type,
            existingConcepts: activeWorkspaceRef.current.knowledge.map((k) => k.title),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'AI extraction unavailable.');
        }

        const ext = data.extraction;
        const matchedRelatedIds = activeWorkspaceRef.current.knowledge
          .filter((k) =>
            (ext.relatedConceptTitles ?? []).some(
              (t: string) => t.toLowerCase() === k.title.toLowerCase()
            )
          )
          .map((k) => k.id);

        const nextPatch: Partial<InboxItem> = {
          title: ext.title || target.title,
          suggestedCategory: ext.suggestedCategory || target.suggestedCategory,
          aiSummary: ext.summary || target.aiSummary,
          extractedClaims:
            Array.isArray(ext.extractedClaims) && ext.extractedClaims.length > 0
              ? ext.extractedClaims
              : target.extractedClaims,
          relatedKnowledgeIds:
            matchedRelatedIds.length > 0
              ? Array.from(new Set([...matchedRelatedIds, ...target.relatedKnowledgeIds]))
              : target.relatedKnowledgeIds,
          conflictWarning: ext.potentialConflict || target.conflictWarning,
          status: ext.potentialConflict || target.duplicateWarning ? 'needs_attention' : 'ready_for_review',
          errorMessage: undefined,
        };

        const before = activeWorkspaceRef.current;
        patchLocalWorkspace((ws) => ({
          ...ws,
          inbox: ws.inbox.map((i) => (i.id === inboxId ? { ...i, ...nextPatch } : i)),
        }));
        await syncGranularOps(
          [{ method: 'PATCH', collection: 'inbox', recordId: inboxId, data: nextPatch }],
          before
        );
        pushToast(`AI extraction ready for "${ext.title || target.title}".`, 'success');
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Extraction failed.';
        setLastError(msg);
        patchLocalWorkspace((ws) => ({
          ...ws,
          inbox: ws.inbox.map((i) =>
            i.id === inboxId
              ? {
                  ...i,
                  status: i.duplicateWarning ? 'needs_attention' : 'ready_for_review',
                  errorMessage: msg,
                }
              : i
          ),
        }));
      } finally {
        setActiveAiRequests((c) => Math.max(0, c - 1));
      }
    },
    [craftFetch, patchLocalWorkspace, pushToast, syncGranularOps]
  );

  const captureToInbox = useCallback(
    async (rawInput: string, options?: { fileName?: string; runAiExtraction?: boolean }) => {
      if (!rawInput.trim()) return null;
      const before = activeWorkspaceRef.current;
      const { workspace: nextWs, item } = createInboxEntry(before, rawInput, {
        fileName: options?.fileName,
      });
      const actEvent = nextWs.activity[0];

      patchLocalWorkspace(() => nextWs);
      setActiveInboxId(item.id);

      const ok = await syncGranularOps(
        [
          { method: 'POST', collection: 'inbox', data: item as unknown as Record<string, unknown> },
          ...(actEvent
            ? [{ method: 'POST' as const, collection: 'activity', data: actEvent as unknown as Record<string, unknown> }]
            : []),
        ],
        before
      );
      if (!ok) return null;

      pushToast('Captured to Inbox for review.', 'success');

      if (options?.runAiExtraction && aiAvailable) {
        window.setTimeout(() => {
          void runInboxAiExtraction(item.id);
        }, 50);
      }
      return item.id;
    },
    [patchLocalWorkspace, syncGranularOps, pushToast, aiAvailable, runInboxAiExtraction]
  );

  const captureMultimodalFile = useCallback(
    async (file: File, promptHint?: string): Promise<string | null> => {
      if (file.size > 8 * 1024 * 1024) {
        const msg = 'File exceeds 8 MB multimodal vision limit.';
        setLastError(msg);
        pushToast(msg, 'warn');
        return null;
      }

      setActiveAiRequests((c) => c + 1);
      try {
        const base64Data = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            const raw = String(reader.result ?? '');
            const idx = raw.indexOf(',');
            resolve(idx >= 0 ? raw.slice(idx + 1) : raw);
          };
          reader.onerror = () => reject(new Error('Failed to read file bytes.'));
          reader.readAsDataURL(file);
        });

        const res = await craftFetch('/api/ai/ingest-multimodal', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mimeType: file.type || (file.name.endsWith('.pdf') ? 'application/pdf' : 'image/png'),
            base64Data,
            fileName: file.name,
            promptHint,
            existingConcepts: activeWorkspaceRef.current.knowledge.map((k) => k.title),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          // Graceful fallback: stage raw metadata in inbox if AI vision is unavailable
          const fallbackMsg = data.error || 'Vision extraction unavailable; queued file reference in Inbox.';
          pushToast(fallbackMsg, 'warn');
          return await captureToInbox(
            `Multimodal file attachment: ${file.name} (${Math.round(file.size / 1024)} KB, ${file.type || 'binary'})${promptHint ? `\nNotes: ${promptHint}` : ''}`,
            { fileName: file.name, runAiExtraction: false }
          );
        }

        const ext = data.extraction;
        const before = activeWorkspaceRef.current;
        const rawText = ext.rawExtractedMarkdown || ext.summary || `Extracted from ${file.name}`;
        const { workspace: nextWs, item } = createInboxEntry(before, rawText, {
          fileName: file.name,
        });
        const matchedRelatedIds = before.knowledge
          .filter((k) =>
            (ext.relatedConceptTitles ?? []).some(
              (t: string) => t.toLowerCase() === k.title.toLowerCase()
            )
          )
          .map((k) => k.id);

        const enrichedItem: InboxItem = {
          ...item,
          title: ext.title || item.title,
          suggestedCategory: ext.suggestedCategory || item.suggestedCategory,
          aiSummary: ext.summary || item.aiSummary,
          extractedClaims:
            Array.isArray(ext.extractedClaims) && ext.extractedClaims.length > 0
              ? ext.extractedClaims
              : item.extractedClaims,
          relatedKnowledgeIds:
            matchedRelatedIds.length > 0
              ? Array.from(new Set([...matchedRelatedIds, ...item.relatedKnowledgeIds]))
              : item.relatedKnowledgeIds,
          conflictWarning: ext.potentialConflict || item.conflictWarning,
          status: ext.potentialConflict ? 'needs_attention' : 'ready_for_review',
        };

        const finalWs: WorkspaceData = {
          ...nextWs,
          inbox: nextWs.inbox.map((entry) => (entry.id === item.id ? enrichedItem : entry)),
        };
        const actEvent = finalWs.activity[0];

        patchLocalWorkspace(() => finalWs);
        setActiveInboxId(enrichedItem.id);

        const ok = await syncGranularOps(
          [
            { method: 'POST', collection: 'inbox', data: enrichedItem as unknown as Record<string, unknown> },
            ...(actEvent
              ? [{ method: 'POST' as const, collection: 'activity', data: actEvent as unknown as Record<string, unknown> }]
              : []),
          ],
          before
        );
        if (!ok) return null;
        pushToast(`Vision extracted "${enrichedItem.title}" into Inbox.`, 'success');
        return enrichedItem.id;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Multimodal capture failed.';
        setLastError(msg);
        pushToast(msg, 'warn');
        return null;
      } finally {
        setActiveAiRequests((c) => Math.max(0, c - 1));
      }
    },
    [craftFetch, captureToInbox, patchLocalWorkspace, syncGranularOps, pushToast]
  );

  const captureVoiceAudio = useCallback(
    async (blob: Blob): Promise<{ transcript?: string; error?: string }> => {
      setActiveAiRequests((c) => c + 1);
      try {
        const base64Data = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            const raw = String(reader.result ?? '');
            const idx = raw.indexOf(',');
            resolve(idx >= 0 ? raw.slice(idx + 1) : raw);
          };
          reader.onerror = () => reject(new Error('Failed to encode audio recording.'));
          reader.readAsDataURL(blob);
        });

        const res = await craftFetch('/api/ai/transcribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mimeType: blob.type || 'audio/webm',
            base64Data,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          const err = data.error || 'Voice transcription is currently unavailable.';
          pushToast(err, 'warn');
          return { error: err };
        }
        pushToast('Voice note transcribed into capture editor.', 'success');
        return { transcript: String(data.transcript ?? '') };
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Voice transcription failed.';
        pushToast(msg, 'warn');
        return { error: msg };
      } finally {
        setActiveAiRequests((c) => Math.max(0, c - 1));
      }
    },
    [craftFetch, pushToast]
  );

  const captureLiveUrl = useCallback(
    async (url: string): Promise<string | null> => {
      setActiveAiRequests((c) => c + 1);
      try {
        const res = await craftFetch('/api/ai/ingest-url', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url: url.trim(),
            existingConcepts: activeWorkspaceRef.current.knowledge.map((k) => k.title),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          const errMsg = data.error || 'Live URL fetch failed; saving link directly to Inbox.';
          pushToast(errMsg, 'warn');
          return await captureToInbox(url.trim(), { runAiExtraction: false });
        }

        const ext = data.extraction;
        const before = activeWorkspaceRef.current;
        const rawText = `${url.trim()}\n\n${ext.rawExtractedMarkdown || ext.summary || ''}`.trim();
        const { workspace: nextWs, item } = createInboxEntry(before, rawText);
        const matchedRelatedIds = before.knowledge
          .filter((k) =>
            (ext.relatedConceptTitles ?? []).some(
              (t: string) => t.toLowerCase() === k.title.toLowerCase()
            )
          )
          .map((k) => k.id);

        const enrichedItem: InboxItem = {
          ...item,
          type: 'website',
          origin: url.trim(),
          title: ext.title || item.title,
          suggestedCategory: ext.suggestedCategory || item.suggestedCategory,
          aiSummary: ext.summary || item.aiSummary,
          extractedClaims:
            Array.isArray(ext.extractedClaims) && ext.extractedClaims.length > 0
              ? ext.extractedClaims
              : item.extractedClaims,
          relatedKnowledgeIds:
            matchedRelatedIds.length > 0
              ? Array.from(new Set([...matchedRelatedIds, ...item.relatedKnowledgeIds]))
              : item.relatedKnowledgeIds,
          conflictWarning: ext.potentialConflict || item.conflictWarning,
          status: ext.potentialConflict ? 'needs_attention' : 'ready_for_review',
        };

        const finalWs: WorkspaceData = {
          ...nextWs,
          inbox: nextWs.inbox.map((entry) => (entry.id === item.id ? enrichedItem : entry)),
        };
        const actEvent = finalWs.activity[0];

        patchLocalWorkspace(() => finalWs);
        setActiveInboxId(enrichedItem.id);

        const ok = await syncGranularOps(
          [
            { method: 'POST', collection: 'inbox', data: enrichedItem as unknown as Record<string, unknown> },
            ...(actEvent
              ? [{ method: 'POST' as const, collection: 'activity', data: actEvent as unknown as Record<string, unknown> }]
              : []),
          ],
          before
        );
        if (!ok) return null;
        pushToast(`Live URL fetched & extracted "${enrichedItem.title}".`, 'success');
        return enrichedItem.id;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Live URL fetch failed.';
        setLastError(msg);
        pushToast(msg, 'warn');
        return null;
      } finally {
        setActiveAiRequests((c) => Math.max(0, c - 1));
      }
    },
    [craftFetch, captureToInbox, patchLocalWorkspace, syncGranularOps, pushToast]
  );

  const approveInboxItem = useCallback(
    (
      inboxId: string,
      overrides?: { title?: string; category?: KnowledgeCategory; mergeIntoKnowledgeId?: string }
    ) => {
      const before = activeWorkspaceRef.current;
      const result = compileInboxItem(before, inboxId, overrides);
      if (!result.compiledKnowledgeId) return;

      const compiledPage = result.workspace.knowledge.find(
        (k) => k.id === result.compiledKnowledgeId
      );
      const createdSource = result.workspace.sources[0];
      const newEdges = result.workspace.edges.slice(
        0,
        result.workspace.edges.length - before.edges.length
      );
      const newActivity = result.workspace.activity[0];

      patchLocalWorkspace(() => result.workspace);

      const ops: Array<{
        method: 'POST' | 'PATCH' | 'DELETE';
        collection: string;
        recordId?: string;
        data?: Record<string, unknown>;
      }> = [];

      if (overrides?.mergeIntoKnowledgeId && compiledPage) {
        ops.push({
          method: 'PATCH',
          collection: 'knowledge',
          recordId: compiledPage.id,
          data: compiledPage as unknown as Record<string, unknown>,
        });
      } else if (compiledPage) {
        ops.push({
          method: 'POST',
          collection: 'knowledge',
          data: compiledPage as unknown as Record<string, unknown>,
        });
      }
      if (createdSource) {
        ops.push({
          method: 'POST',
          collection: 'sources',
          data: createdSource as unknown as Record<string, unknown>,
        });
      }
      for (const edge of newEdges) {
        ops.push({
          method: 'POST',
          collection: 'edges',
          data: edge as unknown as Record<string, unknown>,
        });
      }
      ops.push({ method: 'DELETE', collection: 'inbox', recordId: inboxId });
      if (newActivity) {
        ops.push({
          method: 'POST',
          collection: 'activity',
          data: newActivity as unknown as Record<string, unknown>,
        });
      }

      void syncGranularOps(ops, before).then((ok) => {
        if (ok) {
          pushToast(
            overrides?.mergeIntoKnowledgeId
              ? 'Source merged into canonical Knowledge page.'
              : 'Compiled into Knowledge base and linked in Graph.',
            'success'
          );
        }
      });
    },
    [patchLocalWorkspace, syncGranularOps, pushToast]
  );

  const batchApproveInbox = useCallback(
    (inboxIds: string[]) => {
      if (inboxIds.length === 0) return;
      for (const id of inboxIds) {
        approveInboxItem(id);
      }
    },
    [approveInboxItem]
  );

  const rejectInboxItem = useCallback(
    (inboxId: string) => {
      const before = activeWorkspaceRef.current;
      const snapshot = before.inbox.find((i) => i.id === inboxId);
      if (!snapshot) return;

      patchLocalWorkspace((ws) => ({
        ...ws,
        inbox: ws.inbox.filter((i) => i.id !== inboxId),
      }));

      void syncGranularOps(
        [{ method: 'DELETE', collection: 'inbox', recordId: inboxId }],
        before
      ).then((ok) => {
        if (!ok) return;
        pushToast(`Discarded "${snapshot.title}" from Inbox.`, 'warn', () => {
          patchLocalWorkspace((ws) => ({
            ...ws,
            inbox: [snapshot, ...ws.inbox],
          }));
          void syncGranularOps([
            { method: 'POST', collection: 'inbox', data: snapshot as unknown as Record<string, unknown> },
          ]);
        });
      });
    },
    [patchLocalWorkspace, syncGranularOps, pushToast]
  );

  const createKnowledgePage = useCallback(
    (input: { title: string; category: KnowledgeCategory; summary: string; content: string; tags: string[] }) => {
      const before = activeWorkspaceRef.current;
      const now = new Date().toISOString();
      const id = `knw-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      const page: KnowledgeItem = {
        id,
        slug: slugify(input.title),
        title: input.title.trim(),
        category: input.category,
        summary: input.summary.trim() || input.title.trim(),
        content: input.content.trim() || `## Overview\n${input.summary.trim() || input.title.trim()}`,
        claims: [],
        sourceIds: [],
        projectIds: [],
        tags: input.tags,
        favorite: false,
        verifiedStatus: 'draft',
        createdAt: now,
        updatedAt: now,
        updatedBy: activeRole === 'owner' ? 'You' : `Role:${activeRole}`,
        versions: [
          {
            id: `ver-${Date.now()}`,
            version: 'v1.0',
            timestamp: now,
            author: activeRole === 'owner' ? 'You' : `Role:${activeRole}`,
            authorType: 'human',
            summary: 'Created canonical knowledge page',
            contentSnapshot: input.content.trim(),
          },
        ],
      };

      const actEvent: ActivityEvent = {
        id: `act-${Date.now()}`,
        timestamp: now,
        type: 'knowledge_created',
        actorName: activeRole === 'owner' ? 'You' : `Role:${activeRole}`,
        actorType: 'human',
        summary: `Created knowledge page "${page.title}"`,
        detail: `Category: ${page.category}.`,
        targetType: 'knowledge',
        targetId: page.id,
        targetTitle: page.title,
      };

      patchLocalWorkspace((ws) => ({
        ...ws,
        knowledge: [page, ...ws.knowledge],
        activity: [actEvent, ...ws.activity],
      }));

      void syncGranularOps(
        [
          { method: 'POST', collection: 'knowledge', data: page as unknown as Record<string, unknown> },
          { method: 'POST', collection: 'activity', data: actEvent as unknown as Record<string, unknown> },
        ],
        before
      ).then((ok) => {
        if (ok) pushToast(`Created "${page.title}".`, 'success');
      });

      return id;
    },
    [activeRole, patchLocalWorkspace, syncGranularOps, pushToast]
  );

  const updateKnowledgePage = useCallback(
    (
      id: string,
      patch: {
        title?: string;
        content?: string;
        summary?: string;
        verifiedStatus?: KnowledgeItem['verifiedStatus'];
        favorite?: boolean;
        versionNote?: string;
      }
    ) => {
      const before = activeWorkspaceRef.current;
      const target = before.knowledge.find((k) => k.id === id);
      if (!target) return;

      const now = new Date().toISOString();
      const nextContent = patch.content ?? target.content;
      const nextTitle = patch.title ?? target.title;
      const shouldSnapshot = patch.content !== undefined && patch.content !== target.content;

      const updatedPage: KnowledgeItem = {
        ...target,
        title: nextTitle,
        summary: patch.summary ?? target.summary,
        content: nextContent,
        verifiedStatus: patch.verifiedStatus ?? target.verifiedStatus,
        favorite: patch.favorite ?? target.favorite,
        updatedAt: now,
        updatedBy: activeRole === 'owner' ? 'You' : `Role:${activeRole}`,
        versions: shouldSnapshot
          ? [
              {
                id: `ver-${Date.now()}`,
                version: `v${target.versions.length + 1}.0`,
                timestamp: now,
                author: activeRole === 'owner' ? 'You' : `Role:${activeRole}`,
                authorType: 'human',
                summary: patch.versionNote?.trim() || 'Edited canonical Markdown content',
                contentSnapshot: nextContent,
              },
              ...target.versions,
            ]
          : target.versions,
      };

      // Auto-sync [[wikilink]] references into Graph edges when content changes
      const autoEdges: GraphEdge[] = shouldSnapshot
        ? findMissingWikilinkEdges(before, id, nextContent).map((missing, idx) => ({
            ...missing,
            id: `edg-${Date.now()}-wl-${idx}`,
            createdAt: now,
          }))
        : [];

      const actEvent: ActivityEvent | null = shouldSnapshot
        ? {
            id: `act-${Date.now()}`,
            timestamp: now,
            type: 'knowledge_updated',
            actorName: activeRole === 'owner' ? 'You' : `Role:${activeRole}`,
            actorType: 'human',
            summary: `Updated "${nextTitle}"`,
            detail:
              autoEdges.length > 0
                ? `${patch.versionNote?.trim() || 'Saved canonical version'} · Synced ${autoEdges.length} [[wikilink]] edge(s).`
                : patch.versionNote?.trim() || 'Saved new canonical version snapshot.',
            targetType: 'knowledge',
            targetId: id,
            targetTitle: nextTitle,
          }
        : null;

      patchLocalWorkspace((ws) => ({
        ...ws,
        knowledge: ws.knowledge.map((k) => (k.id === id ? updatedPage : k)),
        edges: autoEdges.length > 0 ? [...autoEdges, ...ws.edges] : ws.edges,
        activity: actEvent ? [actEvent, ...ws.activity] : ws.activity,
      }));

      const ops: Array<{
        method: 'POST' | 'PATCH' | 'DELETE';
        collection: string;
        recordId?: string;
        data?: Record<string, unknown>;
      }> = [
        {
          method: 'PATCH',
          collection: 'knowledge',
          recordId: id,
          data: updatedPage as unknown as Record<string, unknown>,
        },
        ...autoEdges.map((edge) => ({
          method: 'POST' as const,
          collection: 'edges',
          data: edge as unknown as Record<string, unknown>,
        })),
      ];
      if (actEvent) {
        ops.push({
          method: 'POST',
          collection: 'activity',
          data: actEvent as unknown as Record<string, unknown>,
        });
      }

      void syncGranularOps(ops, before).then((ok) => {
        if (ok && patch.content !== undefined) {
          pushToast(
            autoEdges.length > 0
              ? `Saved version & synced ${autoEdges.length} [[wikilink]] graph edge(s).`
              : 'Saved new knowledge version.',
            'success'
          );
        }
      });
    },
    [activeRole, patchLocalWorkspace, syncGranularOps, pushToast]
  );

  const rollbackKnowledgeVersion = useCallback(
    (pageId: string, versionId: string) => {
      const target = activeWorkspaceRef.current.knowledge.find((k) => k.id === pageId);
      if (!target) return;
      const version = target.versions.find((v) => v.id === versionId);
      if (!version) return;
      updateKnowledgePage(pageId, {
        content: version.contentSnapshot,
        versionNote: `Rolled back to ${version.version} (${version.summary})`,
      });
    },
    [updateKnowledgePage]
  );

  const toggleFavoriteKnowledge = useCallback(
    (id: string) => {
      const target = activeWorkspaceRef.current.knowledge.find((k) => k.id === id);
      if (!target) return;
      updateKnowledgePage(id, { favorite: !target.favorite });
    },
    [updateKnowledgePage]
  );

  const addKnowledgeClaim = useCallback(
    (knowledgeId: string, statement: string, status: 'verified' | 'claim', sourceId?: string) => {
      const before = activeWorkspaceRef.current;
      const target = before.knowledge.find((k) => k.id === knowledgeId);
      if (!target) return;

      const now = new Date().toISOString();
      const updatedPage: KnowledgeItem = {
        ...target,
        claims: [
          {
            id: `clm-${Date.now()}`,
            statement: statement.trim(),
            status,
            sourceId,
            updatedAt: now,
          },
          ...target.claims,
        ],
        sourceIds: sourceId ? Array.from(new Set([sourceId, ...target.sourceIds])) : target.sourceIds,
        updatedAt: now,
        updatedBy: 'You',
      };

      patchLocalWorkspace((ws) => ({
        ...ws,
        knowledge: ws.knowledge.map((k) => (k.id === knowledgeId ? updatedPage : k)),
      }));

      void syncGranularOps(
        [
          {
            method: 'PATCH',
            collection: 'knowledge',
            recordId: knowledgeId,
            data: updatedPage as unknown as Record<string, unknown>,
          },
        ],
        before
      ).then((ok) => {
        if (ok) pushToast(`Recorded ${status} statement.`, 'success');
      });
    },
    [patchLocalWorkspace, syncGranularOps, pushToast]
  );

  const createSourceItem = useCallback(
    (input: { title: string; type: SourceType; origin: string; rawContent: string }) => {
      const before = activeWorkspaceRef.current;
      const now = new Date().toISOString();
      const id = `src-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      const src: SourceItem = {
        id,
        title: input.title.trim(),
        type: input.type,
        origin: input.origin.trim() || 'Manual Source Import',
        receivedAt: now,
        status: 'ready_for_review',
        integrityHash: computeContentHash(input.rawContent),
        excerpt: input.rawContent.trim().slice(0, 180),
        rawContent: input.rawContent.trim(),
        linkedKnowledgeIds: [],
        extractionNotes: 'Stored verbatim in Source Library.',
      };
      const actEvent: ActivityEvent = {
        id: `act-${Date.now()}`,
        timestamp: now,
        type: 'source_indexed',
        actorName: 'You',
        actorType: 'human',
        summary: `Archived source "${src.title}"`,
        detail: `Integrity hash ${src.integrityHash}.`,
        targetType: 'source',
        targetId: src.id,
        targetTitle: src.title,
      };

      patchLocalWorkspace((ws) => ({
        ...ws,
        sources: [src, ...ws.sources],
        activity: [actEvent, ...ws.activity],
      }));

      void syncGranularOps(
        [
          { method: 'POST', collection: 'sources', data: src as unknown as Record<string, unknown> },
          { method: 'POST', collection: 'activity', data: actEvent as unknown as Record<string, unknown> },
        ],
        before
      ).then((ok) => {
        if (ok) pushToast(`Source "${src.title}" archived.`, 'success');
      });

      return id;
    },
    [patchLocalWorkspace, syncGranularOps, pushToast]
  );

  const createProject = useCallback(
    (input: { name: string; code: string; description: string; goal: string }) => {
      const before = activeWorkspaceRef.current;
      const now = new Date().toISOString();
      const id = `prj-${Date.now()}`;
      const project: ProjectItem = {
        id,
        code: input.code.trim().toUpperCase() || `PRJ-0${before.projects.length + 1}`,
        name: input.name.trim(),
        description: input.description.trim(),
        status: 'active',
        lastActivityAt: now,
        goals: input.goal.trim() ? [input.goal.trim()] : ['Define initial research milestones.'],
        currentState: 'Workspace context initialized. Link knowledge pages and sources to build shared memory.',
        architectureContext: 'Pending architecture brief.',
        decisions: [],
        tasks: [],
        knowledgeIds: [],
        sourceIds: [],
        dependencies: [],
        risks: [],
        agentContextNote: 'No autonomous writers assigned.',
      };
      const actEvent: ActivityEvent = {
        id: `act-${Date.now()}`,
        timestamp: now,
        type: 'project_updated',
        actorName: 'You',
        actorType: 'human',
        summary: `Created project context "${project.name}"`,
        detail: project.description,
        targetType: 'project',
        targetId: project.id,
        targetTitle: project.name,
      };

      patchLocalWorkspace((ws) => ({
        ...ws,
        projects: [project, ...ws.projects],
        activity: [actEvent, ...ws.activity],
      }));
      setActiveProjectId(id);

      void syncGranularOps(
        [
          { method: 'POST', collection: 'projects', data: project as unknown as Record<string, unknown> },
          { method: 'POST', collection: 'activity', data: actEvent as unknown as Record<string, unknown> },
        ],
        before
      ).then((ok) => {
        if (ok) pushToast(`Project "${project.name}" created.`, 'success');
      });

      return id;
    },
    [patchLocalWorkspace, syncGranularOps, pushToast]
  );

  const toggleTask = useCallback(
    (projectId: string, taskId: string) => {
      const before = activeWorkspaceRef.current;
      const next = toggleProjectTask(before, projectId, taskId);
      const updatedProject = next.projects.find((p) => p.id === projectId);
      const actEvent = next.activity[0];
      if (!updatedProject) return;

      patchLocalWorkspace(() => next);
      void syncGranularOps(
        [
          {
            method: 'PATCH',
            collection: 'projects',
            recordId: projectId,
            data: updatedProject as unknown as Record<string, unknown>,
          },
          ...(actEvent
            ? [{ method: 'POST' as const, collection: 'activity', data: actEvent as unknown as Record<string, unknown> }]
            : []),
        ],
        before
      );
    },
    [patchLocalWorkspace, syncGranularOps]
  );

  const addTask = useCallback(
    (projectId: string, title: string, assignee: string) => {
      if (!title.trim()) return;
      const before = activeWorkspaceRef.current;
      const target = before.projects.find((p) => p.id === projectId);
      if (!target) return;

      const now = new Date().toISOString();
      const updatedProject: ProjectItem = {
        ...target,
        lastActivityAt: now,
        tasks: [
          ...target.tasks,
          {
            id: `tsk-${Date.now()}`,
            title: title.trim(),
            status: 'open',
            assignee: assignee.trim() || 'You',
          },
        ],
      };

      patchLocalWorkspace((ws) => ({
        ...ws,
        projects: ws.projects.map((p) => (p.id === projectId ? updatedProject : p)),
      }));

      void syncGranularOps(
        [
          {
            method: 'PATCH',
            collection: 'projects',
            recordId: projectId,
            data: updatedProject as unknown as Record<string, unknown>,
          },
        ],
        before
      ).then((ok) => {
        if (ok) pushToast('Task added to project.', 'success');
      });
    },
    [patchLocalWorkspace, syncGranularOps, pushToast]
  );

  const recordDecision = useCallback(
    (projectId: string, decision: Omit<ProjectDecision, 'id' | 'date'>) => {
      const before = activeWorkspaceRef.current;
      const next = addProjectDecision(before, projectId, decision);
      const updatedProject = next.projects.find((p) => p.id === projectId);
      const actEvent = next.activity[0];
      if (!updatedProject) return;

      patchLocalWorkspace(() => next);
      void syncGranularOps(
        [
          {
            method: 'PATCH',
            collection: 'projects',
            recordId: projectId,
            data: updatedProject as unknown as Record<string, unknown>,
          },
          ...(actEvent
            ? [{ method: 'POST' as const, collection: 'activity', data: actEvent as unknown as Record<string, unknown> }]
            : []),
        ],
        before
      ).then((ok) => {
        if (ok) pushToast(`Decision "${decision.title}" recorded.`, 'success');
      });
    },
    [patchLocalWorkspace, syncGranularOps, pushToast]
  );

  const createGraphLink = useCallback(
    (sourceId: string, targetId: string, relation: EdgeRelationType, evidenceNote: string) => {
      if (sourceId === targetId) return;
      const before = activeWorkspaceRef.current;
      const now = new Date().toISOString();
      const resolveKind = (id: string) => {
        const k = before.knowledge.find((item) => item.id === id);
        if (k) return k.category === 'person' ? 'person' : k.category === 'decision' ? 'decision' : 'knowledge';
        if (before.projects.some((p) => p.id === id)) return 'project';
        return 'source';
      };
      const sourceTitle =
        before.knowledge.find((k) => k.id === sourceId)?.title ??
        before.projects.find((p) => p.id === sourceId)?.name ??
        before.sources.find((s) => s.id === sourceId)?.title ??
        sourceId;
      const targetTitle =
        before.knowledge.find((k) => k.id === targetId)?.title ??
        before.projects.find((p) => p.id === targetId)?.name ??
        before.sources.find((s) => s.id === targetId)?.title ??
        targetId;

      const edge: GraphEdge = {
        id: `edg-${Date.now()}`,
        sourceId,
        sourceKind: resolveKind(sourceId),
        targetId,
        targetKind: resolveKind(targetId),
        relation,
        evidenceNote: evidenceNote.trim() || 'Linked manually in Graph Explorer',
        createdAt: now,
      };
      const actEvent: ActivityEvent = {
        id: `act-${Date.now()}`,
        timestamp: now,
        type: 'relationship_discovered',
        actorName: 'You',
        actorType: 'human',
        summary: `Linked "${sourceTitle}" ${relation.replace(/_/g, ' ')} "${targetTitle}"`,
        detail: evidenceNote.trim() || 'Manual graph edge created.',
        targetType: 'knowledge',
        targetId: sourceId,
        targetTitle: sourceTitle,
      };

      patchLocalWorkspace((ws) => ({
        ...ws,
        edges: [edge, ...ws.edges],
        activity: [actEvent, ...ws.activity],
      }));

      void syncGranularOps(
        [
          { method: 'POST', collection: 'edges', data: edge as unknown as Record<string, unknown> },
          { method: 'POST', collection: 'activity', data: actEvent as unknown as Record<string, unknown> },
        ],
        before
      ).then((ok) => {
        if (ok) pushToast('Graph relationship stored.', 'success');
      });
    },
    [patchLocalWorkspace, syncGranularOps, pushToast]
  );

  const handleAgentApproval = useCallback(
    (approvalId: string, decision: 'approved' | 'rejected', editedAfterSnapshot?: string) => {
      const before = activeWorkspaceRef.current;
      const existingApproval = before.agentApprovals.find((a) => a.id === approvalId);
      if (!existingApproval || existingApproval.status !== 'pending') return;

      const next = applyAgentApproval(before, approvalId, decision, undefined, editedAfterSnapshot);
      const updatedApproval = next.agentApprovals.find((a) => a.id === approvalId);
      const updatedPage = next.knowledge.find((k) => k.id === existingApproval.targetKnowledgeId);
      const updatedAgent = next.agents.find((a) => a.id === existingApproval.agentId);
      const newEdge = next.edges.length > before.edges.length ? next.edges[0] : null;
      const actEvent = next.activity[0];

      patchLocalWorkspace(() => next);

      const ops: Array<{
        method: 'POST' | 'PATCH' | 'DELETE';
        collection: string;
        recordId?: string;
        data?: Record<string, unknown>;
      }> = [];

      if (updatedApproval) {
        ops.push({
          method: 'PATCH',
          collection: 'agent_approvals',
          recordId: approvalId,
          data: { status: decision, afterSnapshot: updatedApproval.afterSnapshot },
        });
      }
      if (decision === 'approved' && updatedPage) {
        ops.push({
          method: 'PATCH',
          collection: 'knowledge',
          recordId: updatedPage.id,
          data: updatedPage as unknown as Record<string, unknown>,
        });
      }
      if (newEdge) {
        ops.push({
          method: 'POST',
          collection: 'edges',
          data: newEdge as unknown as Record<string, unknown>,
        });
      }
      if (updatedAgent) {
        ops.push({
          method: 'PATCH',
          collection: 'agents',
          recordId: updatedAgent.id,
          data: {
            status: updatedAgent.status,
            writeOpsTotal: updatedAgent.writeOpsTotal,
            lastUpdate: updatedAgent.lastUpdate,
          },
        });
      }
      if (actEvent) {
        ops.push({
          method: 'POST',
          collection: 'activity',
          data: actEvent as unknown as Record<string, unknown>,
        });
      }

      void syncGranularOps(ops, before).then((ok) => {
        if (ok) {
          pushToast(
            decision === 'approved'
              ? 'Agent diff proposal approved and committed to Knowledge.'
              : 'Agent proposal rejected.',
            decision === 'approved' ? 'success' : 'neutral'
          );
        }
      });
    },
    [patchLocalWorkspace, syncGranularOps, pushToast]
  );

  const triggerAgentRun = useCallback(
    async (agentId: string, focusQuery?: string) => {
      const ws = activeWorkspaceRef.current;
      const agent = ws.agents.find((a) => a.id === agentId);
      if (!agent) return;
      if (ws.knowledge.length === 0) {
        pushToast('Add at least one Knowledge page before running an agent analysis.', 'warn');
        return;
      }

      const startedAt = new Date().toISOString();
      patchLocalWorkspace((cur) => ({
        ...cur,
        agents: cur.agents.map((a) =>
          a.id === agentId
            ? { ...a, status: 'working', currentOperation: 'Running multi-step hybrid retrieval...', lastUpdate: startedAt }
            : a
        ),
      }));

      setActiveAiRequests((c) => c + 1);
      try {
        const res = await craftFetch('/api/ai/agent-run', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            workspaceId: ws.id,
            agentId: agent.id,
            focusQuery: focusQuery?.trim() || undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Agent execution failed.');
        }

        // Server persists run, approval, agent state, and activity + broadcasts SSE.
        // Also reconcile immediately so UI updates instantaneously even before SSE arrives.
        const serverRun = data.run as AgentRun | undefined;
        const serverApproval = data.approval as AgentApproval | undefined;
        if (serverRun && serverApproval) {
          patchLocalWorkspace((cur) => ({
            ...cur,
            agents: cur.agents.map((a) =>
              a.id === agentId
                ? {
                    ...a,
                    status: 'waiting_for_review',
                    currentOperation: serverRun.operation,
                    readOpsTotal: a.readOpsTotal + serverRun.readOps,
                    lastUpdate: serverRun.completedAt ?? new Date().toISOString(),
                  }
                : a
            ),
            agentRuns: upsertById(cur.agentRuns, serverRun),
            agentApprovals: upsertById(cur.agentApprovals, serverApproval),
          }));
        } else {
          await refreshWorkspacesFromDb();
        }
        pushToast(
          `${agent.name} staged a Markdown diff proposal (${data.diffSummary || 'ready for review'}).`,
          'success'
        );
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Agent run failed.';
        const failedAt = new Date().toISOString();
        setLastError(msg);
        pushToast(msg, 'warn');
        patchLocalWorkspace((cur) => ({
          ...cur,
          agents: cur.agents.map((a) =>
            a.id === agentId
              ? { ...a, status: 'failed', currentOperation: 'Last run failed — inspect details', lastUpdate: failedAt }
              : a
          ),
        }));
      } finally {
        setActiveAiRequests((c) => Math.max(0, c - 1));
      }
    },
    [craftFetch, patchLocalWorkspace, pushToast, refreshWorkspacesFromDb]
  );

  const connectDefaultAgent = useCallback(() => {
    const before = activeWorkspaceRef.current;
    const now = new Date().toISOString();
    const newAgent: AgentProfile = {
      id: `agt-${Date.now()}`,
      name: 'Atlas Archivist',
      role: 'Ingests incoming sources, extracts structured claims, and stages graph links for review.',
      status: 'idle',
      currentOperation: 'Ready for ingestion and context analysis',
      targetArea: 'Inbox & Knowledge',
      lastUpdate: now,
      permissions: {
        readScopes: ['inbox:*', 'sources:*', 'knowledge:read'],
        writeScopes: ['approvals:propose'],
        requiresHumanApproval: true,
      },
      readOpsTotal: 0,
      writeOpsTotal: 0,
      contextUsageLabel: '0 / 128k ctx',
    };

    patchLocalWorkspace((ws) => ({
      ...ws,
      agents: [...ws.agents, newAgent],
    }));

    void syncGranularOps(
      [{ method: 'POST', collection: 'agents', data: newAgent as unknown as Record<string, unknown> }],
      before
    ).then((ok) => {
      if (ok) pushToast('Connected Atlas Archivist with human-gated write scope.', 'success');
    });
  }, [patchLocalWorkspace, syncGranularOps, pushToast]);

  const runMultiAgentPlaybook = useCallback(
    async (focusQuery: string): Promise<MultiAgentPipelineResult | null> => {
      const ws = activeWorkspaceRef.current;
      if (ws.knowledge.length === 0) {
        pushToast('Add at least one Knowledge page before running a Multi-Agent Playbook.', 'warn');
        return null;
      }
      setActiveAiRequests((c) => c + 1);
      try {
        const res = await craftFetch('/api/ai/playbook-run', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            workspaceId: ws.id,
            focusQuery: focusQuery.trim() || 'Audit workspace claims & synthesize missing links',
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          const msg = data.error || 'Multi-Agent Playbook execution failed.';
          setLastError(msg);
          pushToast(msg, 'warn');
          return null;
        }
        const serverRun = data.run as AgentRun | undefined;
        const serverApproval = data.approval as AgentApproval | undefined;
        if (serverRun && serverApproval) {
          patchLocalWorkspace((cur) => ({
            ...cur,
            agentRuns: upsertById(cur.agentRuns, serverRun),
            agentApprovals: upsertById(cur.agentApprovals, serverApproval),
          }));
        }
        pushToast(
          `Playbook completed (Researcher → Critic → Synthesizer) and staged a diff proposal.`,
          'success'
        );
        return (data.result as MultiAgentPipelineResult) ?? null;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Playbook execution failed.';
        setLastError(msg);
        pushToast(msg, 'warn');
        return null;
      } finally {
        setActiveAiRequests((c) => Math.max(0, c - 1));
      }
    },
    [craftFetch, patchLocalWorkspace, pushToast]
  );

  const reindexSemanticVectors = useCallback(async () => {
    setActiveAiRequests((c) => c + 1);
    try {
      const res = await craftFetch('/api/ai/reindex-embeddings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspaceId: activeWorkspaceRef.current.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data.error || 'Semantic vector indexing unavailable.';
        pushToast(msg, 'warn');
        return null;
      }
      pushToast(
        `Indexed ${data.indexed} new vector(s) · ${data.total} total in gemini-embedding-2 store.`,
        'success'
      );
      return { indexed: Number(data.indexed) || 0, total: Number(data.total) || 0 };
    } catch {
      pushToast('Network error during semantic vector re-indexing.', 'warn');
      return null;
    } finally {
      setActiveAiRequests((c) => Math.max(0, c - 1));
    }
  }, [craftFetch, pushToast]);

  const exportMarkdownVault = useCallback(async () => {
    try {
      const ws = activeWorkspaceRef.current;
      const res = await craftFetch(`/api/workspaces/${encodeURIComponent(ws.id)}/vault-export`);
      if (!res.ok) {
        pushToast('Failed to export Markdown vault.', 'warn');
        return;
      }
      const bundle = (await res.json()) as VaultExportBundle;
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `craft-vault-${ws.code.toLowerCase()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      pushToast(
        `Exported ${bundle.fileCount} Markdown file(s) with Obsidian YAML frontmatter.`,
        'success'
      );
    } catch {
      pushToast('Unable to export Markdown vault.', 'warn');
    }
  }, [craftFetch, pushToast]);

  const importMarkdownVault = useCallback(
    async (files: Array<{ path: string; markdown: string }>): Promise<number> => {
      if (files.length === 0) return 0;
      try {
        const ws = activeWorkspaceRef.current;
        const res = await craftFetch(`/api/workspaces/${encodeURIComponent(ws.id)}/vault-import`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ files }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          pushToast(data.error || 'Failed to import Markdown vault.', 'warn');
          return 0;
        }
        await refreshWorkspacesFromDb();
        const count = Number(data.imported) || 0;
        pushToast(`Imported ${count} Obsidian / Markdown note(s) into Knowledge.`, 'success');
        return count;
      } catch {
        pushToast('Network error importing Markdown vault.', 'warn');
        return 0;
      }
    },
    [craftFetch, refreshWorkspacesFromDb, pushToast]
  );

  const askCraftBrain = useCallback(
    async (question: string) => {
      setActiveAiRequests((c) => c + 1);
      try {
        const res = await craftFetch('/api/ai/ask', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            question,
            workspaceId: activeWorkspaceRef.current.id,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          return { error: data.error || 'Ask CRAFT is currently unavailable.' };
        }
        return {
          answer: data.answer as string,
          hits: Array.isArray(data.hits) ? (data.hits as HybridRetrievalHit[]) : [],
          usedSemanticVectors: Boolean(data.usedSemanticVectors),
        };
      } catch (err: unknown) {
        return { error: err instanceof Error ? err.message : 'Network error calling Ask CRAFT.' };
      } finally {
        setActiveAiRequests((c) => Math.max(0, c - 1));
      }
    },
    [craftFetch]
  );

  const value: WorkspaceContextValue = {
    workspaces,
    activeWorkspace,
    isHydrated,
    refreshWorkspacesFromDb,
    switchWorkspace,
    resetActiveWorkspaceToSeed,
    activeRole,
    setActiveRole,
    activeApiKeyToken,
    setActiveApiKeyToken,
    authUser,
    authSessionToken,
    hasRegisteredUsers,
    authModalOpen,
    setAuthModalOpen,
    registerAccount,
    loginAccount,
    logoutAccount,
    realtimeStatus,
    lastRealtimeEvent,
    collectionCount,
    refreshCollectionCount,
    craftFetch,
    section,
    navigate,
    activeKnowledgeId,
    activeProjectId,
    activeGraphFocusId,
    activeInboxId,
    setActiveInboxId,
    setActiveProjectId,
    setActiveGraphFocusId,
    sidebarCollapsed,
    setSidebarCollapsed,
    mobileNavOpen,
    setMobileNavOpen,
    inspector,
    openInspector: setInspector,
    commandPaletteOpen,
    setCommandPaletteOpen,
    captureModalOpen,
    setCaptureModalOpen,
    theme,
    toggleTheme,
    isOnline,
    aiAvailable,
    activeAiRequests,
    lastError,
    clearError: () => setLastError(null),
    toasts,
    pushToast,
    dismissToast,
    captureToInbox,
    captureMultimodalFile,
    captureVoiceAudio,
    captureLiveUrl,
    runInboxAiExtraction,
    approveInboxItem,
    batchApproveInbox,
    rejectInboxItem,
    createKnowledgePage,
    updateKnowledgePage,
    rollbackKnowledgeVersion,
    toggleFavoriteKnowledge,
    addKnowledgeClaim,
    createSourceItem,
    createProject,
    toggleTask,
    addTask,
    recordDecision,
    createGraphLink,
    handleAgentApproval,
    triggerAgentRun,
    runMultiAgentPlaybook,
    reindexSemanticVectors,
    exportMarkdownVault,
    importMarkdownVault,
    connectDefaultAgent,
    askCraftBrain,
  };

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used within WorkspaceProvider');
  return ctx;
}
