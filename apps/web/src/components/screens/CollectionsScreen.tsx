import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Database,
  Download,
  Eye,
  KeyRound,
  Link2,
  Lock,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Shield,
  ShieldCheck,
  Sparkles,
  Table2,
  Terminal,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import {
  ALL_COLLECTION_MANIFESTS,
  COLLECTION_POLICY_RULES,
  DOMAIN_COLLECTION_MANIFESTS,
  SYSTEM_COLLECTION_MANIFESTS,
  getCollectionManifest,
  getScreenManifest,
  type CollectionAccessRules,
  type CollectionManifest,
  type CollectionPolicyRule,
} from '@craft/manifest';
import type { ApiKeyRecord, AuthUserRecord, CraftRole, McpToolDefinition } from '@craft/types';
import {
  CollectionDataGrid,
  CustomCollectionBuilder,
  ErrorBanner,
  ManifestFilterBar,
  ManifestForm,
  ManifestInspectorView,
  ManifestScreenHeader,
  Modal,
  type CustomCollectionBuilderPayload,
} from '@craft/ui';
import { useWorkspace } from '../../context/WorkspaceContext';

interface CollectionSummaryDto {
  name: string;
  label: string;
  singularLabel?: string;
  kind: 'system' | 'domain' | 'custom';
  isCustom?: boolean;
  tableName: string;
  workspaceScoped: boolean;
  description?: string;
  fieldCount: number;
  recordCount: number;
  rules?: CollectionAccessRules;
  manifest?: CollectionManifest;
}

const EDITABLE_POLICY_OPTIONS = COLLECTION_POLICY_RULES.filter((r) => r !== 'system_only');

export function CollectionsScreen() {
  const {
    activeWorkspace,
    activeRole,
    setActiveRole,
    activeApiKeyToken,
    setActiveApiKeyToken,
    authUser,
    setAuthModalOpen,
    lastRealtimeEvent,
    craftFetch,
    refreshWorkspacesFromDb,
    refreshCollectionCount,
    pushToast,
  } = useWorkspace();
  const screen = getScreenManifest('collections');

  const [selectedName, setSelectedName] = useState<string>('_collections');
  const [activeTab, setActiveTab] = useState<'records' | 'schema' | 'access' | 'bridge'>('records');
  const [summaries, setSummaries] = useState<CollectionSummaryDto[]>([]);
  const [records, setRecords] = useState<Record<string, any>[]>([]);
  const [totalRecords, setTotalRecords] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filter / search / sort / expand state
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [sortField, setSortField] = useState<string | undefined>(undefined);
  const [sortDir, setSortDir] = useState<'ASC' | 'DESC'>('ASC');
  const [expandRelations, setExpandRelations] = useState(false);

  // Modals
  const [inspectedRecord, setInspectedRecord] = useState<Record<string, any> | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<Record<string, any> | null>(null);
  const [builderMode, setBuilderMode] = useState<'create' | 'edit' | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importJsonText, setImportJsonText] = useState('[\n  \n]');
  const [submitting, setSubmitting] = useState(false);

  // API Keys, Local Users (_users) & Access state
  const [apiKeys, setApiKeys] = useState<ApiKeyRecord[]>([]);
  const [members, setMembers] = useState<AuthUserRecord[]>([]);
  const [keysLoading, setKeysLoading] = useState(false);
  const [newKeyName, setNewKeyName] = useState('');
  const [newKeyRole, setNewKeyRole] = useState<CraftRole>('agent');
  const [newKeyScopes, setNewKeyScopes] = useState('knowledge:read, agent_approvals:create, activity:create');
  const [mintedSecret, setMintedSecret] = useState<{ name: string; token: string } | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [tokenInput, setTokenInput] = useState(activeApiKeyToken ?? '');

  // OpenAPI 3.1 & MCP Tool Bridge state
  const [openApiSummary, setOpenApiSummary] = useState<{
    version: string;
    pathCount: number;
    schemaCount: number;
    rawSpec?: Record<string, unknown>;
  } | null>(null);
  const [mcpTools, setMcpTools] = useState<McpToolDefinition[]>([]);
  const [selectedMcpTool, setSelectedMcpTool] = useState<string>('search_brain');
  const [mcpArgsText, setMcpArgsText] = useState('{\n  "query": "knowledge graph",\n  "limit": 4\n}');
  const [mcpResult, setMcpResult] = useState<string | null>(null);
  const [mcpRunning, setMcpRunning] = useState(false);

  // Merge built-in manifests with runtime custom collections from server
  const manifestMap = useMemo(() => {
    const map = new Map<string, CollectionManifest>();
    for (const m of ALL_COLLECTION_MANIFESTS) {
      map.set(m.name, m);
    }
    for (const s of summaries) {
      if (s.manifest) {
        map.set(s.name, s.manifest);
      } else if (s.rules && map.has(s.name)) {
        const existing = map.get(s.name)!;
        map.set(s.name, { ...existing, rules: s.rules });
      }
    }
    return map;
  }, [summaries]);

  const customCollections = useMemo(
    () =>
      summaries
        .filter((s) => s.kind === 'custom' || s.isCustom)
        .map((s) => manifestMap.get(s.name))
        .filter((m): m is CollectionManifest => Boolean(m)),
    [summaries, manifestMap]
  );

  const manifest: CollectionManifest = useMemo(
    () =>
      manifestMap.get(selectedName) ??
      getCollectionManifest(selectedName) ??
      ALL_COLLECTION_MANIFESTS[0],
    [manifestMap, selectedName]
  );

  const relationFieldNames = useMemo(
    () => manifest.fields.filter((f) => Boolean(f.relationCollection)).map((f) => f.name),
    [manifest]
  );

  const countMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of summaries) map.set(s.name, s.recordCount);
    return map;
  }, [summaries]);

  const availableRelationTargets = useMemo(
    () => Array.from(manifestMap.values()).filter((m) => m.kind !== 'system').map((m) => m.name),
    [manifestMap]
  );

  const fetchSummaries = useCallback(async () => {
    try {
      const res = await craftFetch(
        `/api/collections?workspaceId=${encodeURIComponent(activeWorkspace.id)}`
      );
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.collections)) {
        setSummaries(data.collections);
      }
    } catch {
      // keep existing summaries
    }
  }, [craftFetch, activeWorkspace.id]);

  const fetchRecords = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (manifest.workspaceScoped) {
        params.set('workspaceId', activeWorkspace.id);
      }
      if (search.trim()) params.set('search', search.trim());
      if (sortField) {
        params.set('sort', sortField);
        params.set('dir', sortDir);
      }
      if (expandRelations && relationFieldNames.length > 0) {
        params.set('expand', relationFieldNames.join(','));
      }
      for (const [key, value] of Object.entries(filters)) {
        if (value && value !== 'all') {
          params.set(`filter_${key}`, value);
        }
      }
      params.set('perPage', '100');

      const res = await craftFetch(
        `/api/collections/${encodeURIComponent(manifest.name)}/records?${params.toString()}`
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Failed to load ${manifest.name} records.`);
      }
      const list = Array.isArray(data.items) ? data.items : [];
      setRecords(list);
      setTotalRecords(
        typeof data.totalItems === 'number'
          ? data.totalItems
          : typeof data.total === 'number'
            ? data.total
            : list.length
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to query collection.');
      setRecords([]);
      setTotalRecords(0);
    } finally {
      setLoading(false);
    }
  }, [
    craftFetch,
    manifest.name,
    manifest.workspaceScoped,
    activeWorkspace.id,
    search,
    filters,
    sortField,
    sortDir,
    expandRelations,
    relationFieldNames,
  ]);

  const fetchApiKeys = useCallback(async () => {
    setKeysLoading(true);
    try {
      const [keysRes, usersRes] = await Promise.all([
        craftFetch('/api/api-keys'),
        craftFetch('/api/auth/users'),
      ]);
      const keysData = await keysRes.json().catch(() => ({}));
      if (keysRes.ok && Array.isArray(keysData.keys)) {
        setApiKeys(keysData.keys);
      } else {
        setApiKeys([]);
      }
      const usersData = await usersRes.json().catch(() => ({}));
      if (usersRes.ok && Array.isArray(usersData.users)) {
        setMembers(usersData.users);
      } else {
        setMembers([]);
      }
    } catch {
      setApiKeys([]);
      setMembers([]);
    } finally {
      setKeysLoading(false);
    }
  }, [craftFetch]);

  const fetchBridgeSpecs = useCallback(async () => {
    try {
      const [oasRes, mcpRes] = await Promise.all([
        craftFetch('/api/openapi.json'),
        craftFetch('/api/mcp/tools'),
      ]);
      if (oasRes.ok) {
        const spec = await oasRes.json();
        setOpenApiSummary({
          version: String(spec.openapi ?? '3.1.0'),
          pathCount: Object.keys(spec.paths ?? {}).length,
          schemaCount: Object.keys(spec.components?.schemas ?? {}).length,
          rawSpec: spec,
        });
      }
      if (mcpRes.ok) {
        const data = await mcpRes.json();
        if (Array.isArray(data.tools)) {
          setMcpTools(data.tools);
        }
      }
    } catch {
      // ignore offline
    }
  }, [craftFetch]);

  useEffect(() => {
    void fetchSummaries();
  }, [fetchSummaries]);

  useEffect(() => {
    if (activeTab === 'records') {
      void fetchRecords();
    } else if (activeTab === 'access') {
      void fetchApiKeys();
    } else if (activeTab === 'bridge') {
      void fetchBridgeSpecs();
    }
  }, [activeTab, fetchRecords, fetchApiKeys, fetchBridgeSpecs]);

  // Refresh when SSE announces collection or record updates
  useEffect(() => {
    if (!lastRealtimeEvent) return;
    if (
      lastRealtimeEvent.type === 'db.reset' ||
      lastRealtimeEvent.type.startsWith('collection.')
    ) {
      void fetchSummaries();
      if (activeTab === 'records') void fetchRecords();
    } else if (lastRealtimeEvent.collection === manifest.name && activeTab === 'records') {
      void fetchRecords();
      void fetchSummaries();
    } else if (lastRealtimeEvent.collection === '_api_keys' && activeTab === 'access') {
      void fetchApiKeys();
    }
  }, [lastRealtimeEvent, manifest.name, activeTab, fetchSummaries, fetchRecords, fetchApiKeys]);

  const handleSelectCollection = (name: string) => {
    const nextManifest = manifestMap.get(name) ?? getCollectionManifest(name);
    setSelectedName(name);
    setSearch('');
    setFilters({});
    setSortField(nextManifest?.defaultSortField);
    setSortDir(nextManifest?.defaultSortDirection ?? 'DESC');
    setExpandRelations(false);
    setInspectedRecord(null);
    setEditingRecord(null);
    setCreateOpen(false);
    if (activeTab === 'access') {
      setActiveTab('records');
    }
  };

  const handleSortChange = (field: string) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'ASC' ? 'DESC' : 'ASC'));
    } else {
      setSortField(field);
      setSortDir('ASC');
    }
  };

  const handleCreate = async (data: Record<string, any>) => {
    setSubmitting(true);
    setError(null);
    try {
      const res = await craftFetch(
        `/api/collections/${encodeURIComponent(manifest.name)}/records`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            workspaceId: manifest.workspaceScoped ? activeWorkspace.id : undefined,
            data,
          }),
        }
      );
      const body = await res.json();
      if (!res.ok) {
        throw new Error(body.error || 'Failed to create record.');
      }
      setCreateOpen(false);
      pushToast(`Created ${manifest.singularLabel} in "${manifest.name}".`, 'success');
      await Promise.all([fetchRecords(), fetchSummaries(), refreshWorkspacesFromDb()]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Create failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdate = async (data: Record<string, any>) => {
    if (!editingRecord?.id) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await craftFetch(
        `/api/collections/${encodeURIComponent(manifest.name)}/records/${encodeURIComponent(
          String(editingRecord.id)
        )}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            workspaceId: manifest.workspaceScoped ? activeWorkspace.id : undefined,
            data,
          }),
        }
      );
      const body = await res.json();
      if (!res.ok) {
        throw new Error(body.error || 'Failed to update record.');
      }
      setEditingRecord(null);
      pushToast(`Updated record "${editingRecord.id}" in "${manifest.name}".`, 'success');
      await Promise.all([fetchRecords(), fetchSummaries(), refreshWorkspacesFromDb()]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (record: Record<string, any>) => {
    const id = String(record.id ?? '');
    if (!id) return;
    setError(null);
    try {
      const qs = manifest.workspaceScoped
        ? `?workspaceId=${encodeURIComponent(activeWorkspace.id)}`
        : '';
      const res = await craftFetch(
        `/api/collections/${encodeURIComponent(manifest.name)}/records/${encodeURIComponent(id)}${qs}`,
        { method: 'DELETE' }
      );
      const body = await res.json();
      if (!res.ok) {
        throw new Error(body.error || 'Delete rejected.');
      }
      pushToast(`Deleted record "${id}" from "${manifest.name}".`, 'neutral');
      await Promise.all([fetchRecords(), fetchSummaries(), refreshWorkspacesFromDb()]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleSaveCustomCollection = async (payload: CustomCollectionBuilderPayload) => {
    setSubmitting(true);
    setError(null);
    try {
      const isEdit = builderMode === 'edit';
      const url = isEdit
        ? `/api/collections/${encodeURIComponent(manifest.name)}`
        : '/api/collections';
      const res = await craftFetch(url, {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const body = await res.json();
      if (!res.ok) {
        throw new Error(body.error || 'Failed to save custom collection schema.');
      }
      setBuilderMode(null);
      await Promise.all([fetchSummaries(), refreshCollectionCount()]);
      if (!isEdit && body.manifest?.name) {
        setSelectedName(body.manifest.name);
        setActiveTab('records');
      }
      pushToast(
        isEdit
          ? `Updated schema for custom collection "${payload.label}".`
          : `Created runtime collection "${payload.label}" (${payload.name}).`,
        'success'
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Schema save failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteCustomCollection = async () => {
    if (!manifest.isCustom) return;
    setError(null);
    try {
      const res = await craftFetch(
        `/api/collections/${encodeURIComponent(manifest.name)}`,
        { method: 'DELETE' }
      );
      const body = await res.json();
      if (!res.ok) {
        throw new Error(body.error || 'Failed to delete custom collection.');
      }
      pushToast(`Deleted custom collection "${manifest.name}".`, 'neutral');
      setSelectedName('_collections');
      setActiveTab('records');
      await Promise.all([fetchSummaries(), refreshCollectionCount()]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Delete collection failed.');
    }
  };

  const handleExportJson = async () => {
    setError(null);
    try {
      const qs = manifest.workspaceScoped
        ? `?workspaceId=${encodeURIComponent(activeWorkspace.id)}`
        : '';
      const res = await craftFetch(
        `/api/collections/${encodeURIComponent(manifest.name)}/export${qs}`
      );
      const body = await res.json();
      if (!res.ok) {
        throw new Error(body.error || 'Export failed.');
      }
      const blob = new Blob([JSON.stringify(body, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `craft-${manifest.name}-snapshot.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      pushToast(`Exported ${body.count ?? 0} record(s) from "${manifest.name}".`, 'success');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Export failed.');
    }
  };

  const handleImportJson = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const parsed = JSON.parse(importJsonText);
      const items = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.items)
          ? parsed.items
          : null;
      if (!items || items.length === 0) {
        throw new Error('Provide a JSON array of records or a CRAFT export snapshot with "items".');
      }
      const res = await craftFetch(
        `/api/collections/${encodeURIComponent(manifest.name)}/import`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            workspaceId: manifest.workspaceScoped ? activeWorkspace.id : undefined,
            items,
          }),
        }
      );
      const body = await res.json();
      if (!res.ok) {
        throw new Error(body.error || 'Import failed.');
      }
      setImportOpen(false);
      pushToast(`Imported ${body.imported ?? items.length} record(s) into "${manifest.name}".`, 'success');
      await Promise.all([fetchRecords(), fetchSummaries(), refreshWorkspacesFromDb()]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Invalid JSON import payload.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateCollectionRule = async (
    colName: string,
    op: keyof CollectionAccessRules,
    rule: CollectionPolicyRule
  ) => {
    setError(null);
    try {
      const res = await craftFetch(`/api/collections/${encodeURIComponent(colName)}/rules`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rules: { [op]: rule } }),
      });
      const body = await res.json();
      if (!res.ok) {
        throw new Error(body.error || 'Rule update rejected.');
      }
      pushToast(`Updated ${colName}.${op} policy -> ${rule}.`, 'success');
      await fetchSummaries();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update rule.');
    }
  };

  const handleMintKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKeyName.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const scopes = newKeyScopes
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await craftFetch('/api/api-keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newKeyName.trim(),
          role: newKeyRole,
          scopes,
          workspaceId: activeWorkspace.id,
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        throw new Error(body.error || 'Failed to mint API key.');
      }
      const secretToken = String(body.plainToken ?? body.plaintextToken ?? '');
      setMintedSecret({ name: body.record.name, token: secretToken });
      setCopiedSecret(false);
      setNewKeyName('');
      pushToast(`Minted scoped API key "${body.record.name}".`, 'success');
      await Promise.all([fetchApiKeys(), fetchSummaries()]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Key creation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevokeKey = async (keyId: string, name: string) => {
    setError(null);
    try {
      const res = await craftFetch(`/api/api-keys/${encodeURIComponent(keyId)}/revoke`, {
        method: 'POST',
      });
      const body = await res.json();
      if (!res.ok) {
        throw new Error(body.error || 'Revoke rejected.');
      }
      pushToast(`Revoked API key "${name}".`, 'neutral');
      await Promise.all([fetchApiKeys(), fetchSummaries()]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Revoke failed.');
    }
  };

  const handleUpdateMemberRole = async (userId: string, role: CraftRole) => {
    setError(null);
    try {
      const res = await craftFetch(`/api/auth/users/${encodeURIComponent(userId)}/role`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Unable to update member role.');
      }
      pushToast(`Updated member role to "${role}".`, 'success');
      await fetchApiKeys();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Role update failed.');
    }
  };

  const handleDownloadOpenApi = () => {
    if (!openApiSummary?.rawSpec) return;
    const blob = new Blob([JSON.stringify(openApiSummary.rawSpec, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'craft-openapi-3.1.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    pushToast('Downloaded OpenAPI 3.1 specification.', 'success');
  };

  const handleSelectMcpTool = (toolName: string) => {
    setSelectedMcpTool(toolName);
    setMcpResult(null);
    const firstPage = activeWorkspace.knowledge[0];
    if (toolName === 'search_brain') {
      setMcpArgsText('{\n  "query": "knowledge graph",\n  "limit": 4\n}');
    } else if (toolName === 'list_collections') {
      setMcpArgsText('{\n  "kind": "all"\n}');
    } else if (toolName === 'read_page') {
      setMcpArgsText(JSON.stringify({ pageIdOrTitle: firstPage?.title ?? '' }, null, 2));
    } else if (toolName === 'query_collection') {
      setMcpArgsText('{\n  "collection": "knowledge",\n  "limit": 5\n}');
    } else if (toolName === 'propose_diff') {
      setMcpArgsText(
        JSON.stringify(
          {
            targetKnowledgeId: firstPage?.id ?? '',
            title: 'MCP Verification Note',
            proposedMarkdown: '- Verified external MCP tool bridge integration.',
            rationale: 'Live MCP sandbox test from Collections Bridge tab.',
          },
          null,
          2
        )
      );
    }
  };

  const handleRunMcpTool = async (e: React.FormEvent) => {
    e.preventDefault();
    setMcpRunning(true);
    setError(null);
    try {
      const parsedArgs = JSON.parse(mcpArgsText || '{}');
      const res = await craftFetch('/api/mcp/call', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tool: selectedMcpTool,
          workspaceId: activeWorkspace.id,
          arguments: parsedArgs,
        }),
      });
      const data = await res.json();
      setMcpResult(JSON.stringify(data, null, 2));
      if (!res.ok) {
        pushToast(data.error || `MCP tool "${selectedMcpTool}" returned ${res.status}.`, 'warn');
      } else {
        pushToast(`MCP tool "${selectedMcpTool}" executed cleanly.`, 'success');
        if (selectedMcpTool === 'propose_diff') {
          void refreshWorkspacesFromDb();
        }
      }
    } catch (err: unknown) {
      setMcpResult(
        JSON.stringify(
          { error: err instanceof Error ? err.message : 'Invalid JSON arguments.' },
          null,
          2
        )
      );
    } finally {
      setMcpRunning(false);
    }
  };

  const handleReseedAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await craftFetch('/api/db/reset', { method: 'POST' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Failed to re-seed MikroORM fake-db.');
      pushToast('File-backed SQLite re-seeded from fake-db.', 'success');
      await Promise.all([
        fetchSummaries(),
        fetchRecords(),
        refreshWorkspacesFromDb(),
        refreshCollectionCount(),
      ]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Re-seed failed.');
    } finally {
      setLoading(false);
    }
  };

  const canCreate = manifest.rules.create !== 'system_only';
  const canUpdate = manifest.rules.update !== 'system_only';
  const canDelete = manifest.rules.delete !== 'system_only';
  const isReadOnlySystem = !canCreate && !canUpdate && !canDelete;

  return (
    <div className="space-y-5 pb-8">
      <ManifestScreenHeader
        screen={screen}
        actions={
          <>
            <button
              type="button"
              onClick={() => void Promise.all([fetchSummaries(), fetchRecords()])}
              className="inline-flex items-center gap-1.5 border border-[var(--craft-border-strong)] bg-[var(--craft-surface)] px-3 py-2 text-xs font-medium text-[var(--craft-text)] hover:bg-[var(--craft-surface-raised)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => void handleReseedAll()}
              className="inline-flex items-center gap-1.5 border border-[var(--craft-border-strong)] bg-[var(--craft-surface)] px-3 py-2 text-xs font-medium text-[var(--craft-text)] hover:border-[var(--craft-accent)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Re-seed Fake-DB
            </button>
            <button
              type="button"
              onClick={() => setBuilderMode('create')}
              className="inline-flex items-center gap-1.5 border border-[var(--craft-accent)] bg-[var(--craft-surface)] px-3 py-2 text-xs font-semibold text-[var(--craft-accent)] hover:bg-[var(--craft-accent)]/10 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              New Collection
            </button>
            {canCreate && activeTab === 'records' && (
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="inline-flex items-center gap-1.5 bg-[var(--craft-accent)] px-3.5 py-2 text-xs font-semibold text-[var(--craft-accent-ink)] hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                New {manifest.singularLabel}
              </button>
            )}
          </>
        }
      />

      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      <div className="grid grid-cols-1 lg:grid-cols-[232px_minmax(0,1fr)] gap-5 items-start">
        {/* Left Rail: PocketBase-style System + Domain + Custom Collection Registry */}
        <aside
          aria-label="Registered ORM collections"
          className="border border-[var(--craft-border)] bg-[var(--craft-surface)] divide-y divide-[var(--craft-border)]"
        >
          <div className="p-3">
            <p className="font-mono text-[10px] tracking-[0.14em] text-[var(--craft-text-muted)] mb-2 flex items-center justify-between">
              <span>SYSTEM COLLECTIONS</span>
              <span className="tabular-nums">{SYSTEM_COLLECTION_MANIFESTS.length}</span>
            </p>
            <div className="space-y-0.5">
              {SYSTEM_COLLECTION_MANIFESTS.map((col) => {
                const active = col.name === manifest.name && activeTab !== 'access';
                const count = countMap.get(col.name);
                return (
                  <button
                    key={col.name}
                    type="button"
                    onClick={() => handleSelectCollection(col.name)}
                    aria-current={active ? 'true' : undefined}
                    className={`flex w-full items-center justify-between gap-2 px-2.5 py-2 text-left text-xs cursor-pointer ${
                      active
                        ? 'bg-[var(--craft-surface-raised)] border border-[var(--craft-accent)] text-[var(--craft-text)] font-semibold'
                        : 'border border-transparent text-[var(--craft-text-secondary)] hover:bg-[var(--craft-surface-raised)]/60 hover:text-[var(--craft-text)]'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <ShieldCheck
                        className={`h-3.5 w-3.5 shrink-0 ${
                          active ? 'text-[var(--craft-accent)]' : 'text-[var(--craft-warn)]'
                        }`}
                        aria-hidden="true"
                      />
                      <span className="font-mono text-[11px] truncate">{col.name}</span>
                    </span>
                    <span className="font-mono text-[10px] tabular-nums text-[var(--craft-text-muted)] shrink-0">
                      {count !== undefined ? count : '—'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-3">
            <p className="font-mono text-[10px] tracking-[0.14em] text-[var(--craft-text-muted)] mb-2 flex items-center justify-between">
              <span>DOMAIN COLLECTIONS</span>
              <span className="tabular-nums">{DOMAIN_COLLECTION_MANIFESTS.length}</span>
            </p>
            <div className="space-y-0.5">
              {DOMAIN_COLLECTION_MANIFESTS.map((col) => {
                const active = col.name === manifest.name && activeTab !== 'access';
                const count = countMap.get(col.name);
                return (
                  <button
                    key={col.name}
                    type="button"
                    onClick={() => handleSelectCollection(col.name)}
                    aria-current={active ? 'true' : undefined}
                    className={`flex w-full items-center justify-between gap-2 px-2.5 py-2 text-left text-xs cursor-pointer ${
                      active
                        ? 'bg-[var(--craft-surface-raised)] border border-[var(--craft-accent)] text-[var(--craft-text)] font-semibold'
                        : 'border border-transparent text-[var(--craft-text-secondary)] hover:bg-[var(--craft-surface-raised)]/60 hover:text-[var(--craft-text)]'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Database
                        className={`h-3.5 w-3.5 shrink-0 ${
                          active ? 'text-[var(--craft-accent)]' : 'text-[var(--craft-text-muted)]'
                        }`}
                        aria-hidden="true"
                      />
                      <span className="truncate">{col.label}</span>
                    </span>
                    <span className="font-mono text-[10px] tabular-nums text-[var(--craft-text-muted)] shrink-0">
                      {count !== undefined ? count : '—'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-3">
            <div className="font-mono text-[10px] tracking-[0.14em] text-[var(--craft-text-muted)] mb-2 flex items-center justify-between">
              <span>CUSTOM COLLECTIONS</span>
              <span className="tabular-nums">{customCollections.length}</span>
            </div>
            {customCollections.length === 0 ? (
              <p className="text-[11px] text-[var(--craft-text-muted)] px-1 pb-2">
                No runtime custom collections yet.
              </p>
            ) : (
              <div className="space-y-0.5 mb-2">
                {customCollections.map((col) => {
                  const active = col.name === manifest.name && activeTab !== 'access';
                  const count = countMap.get(col.name);
                  return (
                    <button
                      key={col.name}
                      type="button"
                      onClick={() => handleSelectCollection(col.name)}
                      aria-current={active ? 'true' : undefined}
                      className={`flex w-full items-center justify-between gap-2 px-2.5 py-2 text-left text-xs cursor-pointer ${
                        active
                          ? 'bg-[var(--craft-surface-raised)] border border-[var(--craft-accent)] text-[var(--craft-text)] font-semibold'
                          : 'border border-transparent text-[var(--craft-text-secondary)] hover:bg-[var(--craft-surface-raised)]/60 hover:text-[var(--craft-text)]'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Sparkles
                          className={`h-3.5 w-3.5 shrink-0 ${
                            active ? 'text-[var(--craft-accent)]' : 'text-[var(--craft-lime)]'
                          }`}
                          aria-hidden="true"
                        />
                        <span className="truncate">{col.label}</span>
                      </span>
                      <span className="font-mono text-[10px] tabular-nums text-[var(--craft-text-muted)] shrink-0">
                        {count !== undefined ? count : '—'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
            <button
              type="button"
              onClick={() => setBuilderMode('create')}
              className="w-full inline-flex items-center justify-center gap-1.5 border border-dashed border-[var(--craft-border-strong)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--craft-text-secondary)] hover:border-[var(--craft-accent)] hover:text-[var(--craft-accent)] cursor-pointer"
            >
              <Plus className="h-3 w-3" aria-hidden="true" />
              Create Custom Collection
            </button>
          </div>
        </aside>

        {/* Right Main Explorer Area */}
        <section className="space-y-4 min-w-0">
          {/* Active Collection Meta Strip + Records / Schema / Access & Keys Switcher */}
          <div className="border border-[var(--craft-border)] bg-[var(--craft-surface)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[11px] text-[var(--craft-text-muted)]">
                <span className="text-[var(--craft-accent)] font-semibold">{manifest.name}</span>
                <span aria-hidden="true">·</span>
                <span>SQL: {manifest.tableName}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{manifest.fields.length} fields</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{totalRecords} records</span>
                {manifest.isCustom && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[var(--craft-lime)] font-semibold">runtime custom</span>
                  </>
                )}
                {isReadOnlySystem && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 text-[var(--craft-warn)]">
                      <Lock className="h-3 w-3" aria-hidden="true" />
                      read-only system
                    </span>
                  </>
                )}
              </div>
              <p className="mt-1 text-xs text-[var(--craft-text-secondary)]">
                {manifest.description}
              </p>
            </div>

            <div
              role="tablist"
              aria-label="Collection view mode"
              className="inline-flex border border-[var(--craft-border)] bg-[var(--craft-bg)] p-0.5 shrink-0"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'records'}
                onClick={() => setActiveTab('records')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                  activeTab === 'records'
                    ? 'bg-[var(--craft-surface-raised)] text-[var(--craft-text)]'
                    : 'text-[var(--craft-text-muted)] hover:text-[var(--craft-text)]'
                }`}
              >
                <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
                Records
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'schema'}
                onClick={() => setActiveTab('schema')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                  activeTab === 'schema'
                    ? 'bg-[var(--craft-surface-raised)] text-[var(--craft-text)]'
                    : 'text-[var(--craft-text-muted)] hover:text-[var(--craft-text)]'
                }`}
              >
                <Database className="h-3.5 w-3.5" aria-hidden="true" />
                Schema ({manifest.fields.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'access'}
                onClick={() => setActiveTab('access')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                  activeTab === 'access'
                    ? 'bg-[var(--craft-surface-raised)] text-[var(--craft-text)]'
                    : 'text-[var(--craft-text-muted)] hover:text-[var(--craft-text)]'
                }`}
              >
                <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                Access & Keys
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'bridge'}
                onClick={() => setActiveTab('bridge')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                  activeTab === 'bridge'
                    ? 'bg-[var(--craft-surface-raised)] text-[var(--craft-text)]'
                    : 'text-[var(--craft-text-muted)] hover:text-[var(--craft-text)]'
                }`}
              >
                <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
                API & MCP
              </button>
            </div>
          </div>

          {activeTab === 'records' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex-1 min-w-[260px]">
                  <ManifestFilterBar
                    manifest={manifest}
                    search={search}
                    onSearchChange={setSearch}
                    filters={filters}
                    onFilterChange={(field, val) =>
                      setFilters((prev) => ({ ...prev, [field]: val }))
                    }
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {relationFieldNames.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setExpandRelations((prev) => !prev)}
                      aria-pressed={expandRelations}
                      className={`inline-flex items-center gap-1.5 border px-2.5 py-2 font-mono text-[11px] cursor-pointer whitespace-nowrap ${
                        expandRelations
                          ? 'border-[var(--craft-lime)] bg-[var(--craft-lime)]/10 text-[var(--craft-lime)] font-semibold'
                          : 'border-[var(--craft-border)] bg-[var(--craft-surface)] text-[var(--craft-text-secondary)] hover:text-[var(--craft-text)]'
                      }`}
                    >
                      <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                      {expandRelations ? 'Relations Expanded' : 'Expand Relations'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleExportJson()}
                    className="inline-flex items-center gap-1.5 border border-[var(--craft-border)] bg-[var(--craft-surface)] px-2.5 py-2 font-mono text-[11px] text-[var(--craft-text-secondary)] hover:text-[var(--craft-text)] hover:border-[var(--craft-border-strong)] cursor-pointer whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Export JSON
                  </button>
                  {canCreate && (
                    <button
                      type="button"
                      onClick={() => setImportOpen(true)}
                      className="inline-flex items-center gap-1.5 border border-[var(--craft-border)] bg-[var(--craft-surface)] px-2.5 py-2 font-mono text-[11px] text-[var(--craft-text-secondary)] hover:text-[var(--craft-text)] hover:border-[var(--craft-border-strong)] cursor-pointer whitespace-nowrap"
                    >
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      Import JSON
                    </button>
                  )}
                </div>
              </div>

              <CollectionDataGrid
                manifest={manifest}
                records={records}
                loading={loading}
                showIdColumn
                sortField={sortField}
                sortDir={sortDir}
                onSortChange={handleSortChange}
                onSelectRow={(record) => setInspectedRecord(record)}
                emptyActionLabel={canCreate ? `New ${manifest.singularLabel}` : undefined}
                onEmptyAction={canCreate ? () => setCreateOpen(true) : undefined}
                renderCell={(field, record) => {
                  const expanded = record._expanded?.[field.name];
                  if (expandRelations && expanded) {
                    const label =
                      expanded.title ?? expanded.name ?? expanded.label ?? expanded.id;
                    return (
                      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[var(--craft-lime)]">
                        <Link2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span className="truncate max-w-[180px]">{String(label)}</span>
                      </span>
                    );
                  }
                  return undefined;
                }}
                renderRowActions={(record) => (
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setInspectedRecord(record)}
                      aria-label={`Inspect record ${String(record.id)}`}
                      className="p-1.5 border border-[var(--craft-border)] text-[var(--craft-text-secondary)] hover:text-[var(--craft-text)] hover:border-[var(--craft-border-strong)] cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    {canUpdate && (
                      <button
                        type="button"
                        onClick={() => setEditingRecord(record)}
                        aria-label={`Edit record ${String(record.id)}`}
                        className="p-1.5 border border-[var(--craft-border)] text-[var(--craft-text-secondary)] hover:text-[var(--craft-accent)] hover:border-[var(--craft-border-strong)] cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => void handleDelete(record)}
                        aria-label={`Delete record ${String(record.id)}`}
                        className="p-1.5 border border-[var(--craft-border)] text-[var(--craft-text-secondary)] hover:text-[var(--craft-danger)] hover:border-[var(--craft-danger)] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                )}
              />
            </>
          )}

          {activeTab === 'schema' && (
            <div className="space-y-4">
              {manifest.isCustom && (
                <div className="flex flex-wrap items-center justify-between gap-2 border border-[var(--craft-lime)]/40 bg-[var(--craft-surface)] px-4 py-3">
                  <p className="text-xs text-[var(--craft-text-secondary)]">
                    Runtime custom collection stored in <code className="font-mono text-[var(--craft-text)]">_custom_records</code>. Edit fields or policy rules live without restarting the server.
                  </p>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setBuilderMode('edit')}
                      className="inline-flex items-center gap-1.5 border border-[var(--craft-border-strong)] px-3 py-1.5 text-xs font-medium text-[var(--craft-text)] hover:border-[var(--craft-accent)] cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      Edit Schema
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteCustomCollection()}
                      className="inline-flex items-center gap-1.5 border border-[var(--craft-danger)]/60 px-3 py-1.5 text-xs font-medium text-[var(--craft-danger)] hover:bg-[var(--craft-danger)]/10 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Delete Collection
                    </button>
                  </div>
                </div>
              )}

              <div className="overflow-x-auto border border-[var(--craft-border)] bg-[var(--craft-surface)]">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--craft-border)] bg-[var(--craft-surface-raised)] font-mono text-[11px] text-[var(--craft-text-muted)]">
                      <th className="px-3.5 py-2.5 font-medium">Field</th>
                      <th className="px-3.5 py-2.5 font-medium">Type</th>
                      <th className="px-3.5 py-2.5 font-medium">Constraints</th>
                      <th className="px-3.5 py-2.5 font-medium">UI Widget</th>
                      <th className="px-3.5 py-2.5 font-medium">Surface Binding</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--craft-border)]">
                    {manifest.fields.map((field) => {
                      const constraints = [
                        field.required ? 'required' : 'optional',
                        field.indexed ? 'indexed' : null,
                        field.nullable ? 'nullable' : null,
                        field.relationCollection ? `-> ${field.relationCollection}` : null,
                        field.options ? `enum(${field.options.length})` : null,
                      ]
                        .filter(Boolean)
                        .join(' · ');

                      const bindings = [
                        field.ui.showInTable ? 'grid' : null,
                        field.ui.showInInspector !== false ? 'inspector' : null,
                        field.ui.creatable ? 'create' : null,
                        field.ui.editable ? 'edit' : null,
                        field.ui.filterable ? 'filter' : null,
                      ]
                        .filter(Boolean)
                        .join(', ');

                      return (
                        <tr key={field.name} className="hover:bg-[var(--craft-surface-raised)]/50">
                          <td className="px-3.5 py-2.5 font-mono text-[11px] font-medium text-[var(--craft-text)]">
                            {field.name}
                          </td>
                          <td className="px-3.5 py-2.5 font-mono text-[11px] text-[var(--craft-accent)]">
                            {field.type}
                          </td>
                          <td className="px-3.5 py-2.5 font-mono text-[11px] text-[var(--craft-text-secondary)]">
                            {constraints}
                          </td>
                          <td className="px-3.5 py-2.5 font-mono text-[11px] text-[var(--craft-text-muted)]">
                            {field.ui.widget}
                          </td>
                          <td className="px-3.5 py-2.5 font-mono text-[11px] text-[var(--craft-text-secondary)]">
                            {bindings || 'internal'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="border border-[var(--craft-border)] bg-[var(--craft-surface)] p-4">
                <p className="font-mono text-[10px] tracking-[0.12em] text-[var(--craft-text-muted)] mb-2">
                  ACCESS RULES CONTRACT ({manifest.entityName})
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 font-mono text-[11px]">
                  {(['list', 'view', 'create', 'update', 'delete'] as const).map((op) => {
                    const rule = manifest.rules[op];
                    return (
                      <div
                        key={op}
                        className="border border-[var(--craft-border)] bg-[var(--craft-bg)] px-2.5 py-2"
                      >
                        <span className="block text-[10px] text-[var(--craft-text-muted)] uppercase">
                          {op}
                        </span>
                        <span
                          className={
                            rule === 'system_only' || rule === 'owner_only'
                              ? 'text-[var(--craft-warn)] font-medium'
                              : 'text-[var(--craft-lime)] font-medium'
                          }
                        >
                          {rule}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'access' && (
            <div className="space-y-5">
              {/* Active Principal Switcher + Live Bearer Token Tester */}
              <div className="border border-[var(--craft-border)] bg-[var(--craft-surface)] p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--craft-border)] pb-3">
                  <div>
                    <h2 className="font-mono text-[11px] font-semibold tracking-[0.14em] text-[var(--craft-accent)] flex items-center gap-1.5">
                      <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                      ACTIVE PRINCIPAL & POLICY SANDBOX
                    </h2>
                    <p className="mt-0.5 text-xs text-[var(--craft-text-secondary)]">
                      Switch your active role or attach an in-memory Agent API Key to test real server-side 403 policy denials.
                    </p>
                  </div>
                  <span className="font-mono text-[11px] px-2.5 py-1 border border-[var(--craft-border-strong)] bg-[var(--craft-bg)] text-[var(--craft-text)]">
                    Active: {activeApiKeyToken ? 'Bearer API Key' : `Role "${activeRole}"`}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <p className="font-mono text-[10px] tracking-[0.12em] text-[var(--craft-text-muted)]">
                      SIMULATED SESSION ROLE
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                      {(['owner', 'editor', 'agent', 'viewer'] as CraftRole[]).map((role) => (
                        <button
                          key={role}
                          type="button"
                          onClick={() => {
                            setActiveApiKeyToken(null);
                            setTokenInput('');
                            setActiveRole(role);
                            pushToast(`Switched active policy role to "${role}".`, 'neutral');
                          }}
                          className={`px-3 py-2 font-mono text-xs uppercase border cursor-pointer ${
                            !activeApiKeyToken && activeRole === role
                              ? 'border-[var(--craft-accent)] bg-[var(--craft-accent)]/15 text-[var(--craft-accent)] font-semibold'
                              : 'border-[var(--craft-border)] bg-[var(--craft-bg)] text-[var(--craft-text-secondary)] hover:text-[var(--craft-text)]'
                          }`}
                        >
                          {role}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="font-mono text-[10px] tracking-[0.12em] text-[var(--craft-text-muted)]">
                      IN-MEMORY BEARER KEY TEST (NOT SAVED TO DISK)
                    </p>
                    <div className="flex gap-2">
                      <input
                        type="password"
                        value={tokenInput}
                        onChange={(e) => setTokenInput(e.target.value)}
                        placeholder="Paste craft_live_... token to test"
                        aria-label="In-memory Bearer API key token"
                        className="flex-1 border border-[var(--craft-border)] bg-[var(--craft-bg)] px-2.5 py-1.5 font-mono text-xs text-[var(--craft-text)]"
                      />
                      {activeApiKeyToken ? (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveApiKeyToken(null);
                            setTokenInput('');
                            pushToast('Cleared Bearer token — returned to session role.', 'neutral');
                          }}
                          className="border border-[var(--craft-border-strong)] px-3 py-1.5 text-xs text-[var(--craft-text)] cursor-pointer whitespace-nowrap"
                        >
                          Clear
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={!tokenInput.trim()}
                          onClick={() => {
                            setActiveApiKeyToken(tokenInput.trim());
                            pushToast('Attached Bearer API Key in memory for live requests.', 'success');
                          }}
                          className="bg-[var(--craft-surface-raised)] border border-[var(--craft-border-strong)] hover:border-[var(--craft-accent)] px-3 py-1.5 text-xs font-medium text-[var(--craft-text)] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                        >
                          Apply Key
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Agent API Keys Manager (_api_keys) */}
              <div className="border border-[var(--craft-border)] bg-[var(--craft-surface)] p-4 space-y-4">
                <div className="flex items-center justify-between gap-2 border-b border-[var(--craft-border)] pb-3">
                  <div>
                    <h2 className="font-mono text-[11px] font-semibold tracking-[0.14em] text-[var(--craft-text)] flex items-center gap-1.5">
                      <KeyRound className="h-3.5 w-3.5 text-[var(--craft-accent)]" aria-hidden="true" />
                      AGENT & SERVICE API KEYS (_api_keys)
                    </h2>
                    <p className="mt-0.5 text-xs text-[var(--craft-text-secondary)]">
                      Tokens are SHA-256 hashed in SQLite. Plaintext secrets are revealed once upon minting.
                    </p>
                  </div>
                </div>

                {mintedSecret && (
                  <div className="border border-[var(--craft-lime)] bg-[var(--craft-lime)]/10 p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-mono text-[11px] font-semibold text-[var(--craft-lime)]">
                        ONCE-ONLY SECRET FOR &ldquo;{mintedSecret.name}&rdquo; — COPY NOW
                      </p>
                      <button
                        type="button"
                        onClick={() => setMintedSecret(null)}
                        className="font-mono text-[10px] text-[var(--craft-text-muted)] hover:text-[var(--craft-text)] cursor-pointer"
                      >
                        Dismiss
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <code className="flex-1 min-w-[200px] border border-[var(--craft-border)] bg-[var(--craft-bg)] px-2.5 py-1.5 font-mono text-xs text-[var(--craft-text)] break-all">
                        {mintedSecret.token}
                      </code>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(mintedSecret.token);
                          setCopiedSecret(true);
                        }}
                        className="inline-flex items-center gap-1 border border-[var(--craft-border-strong)] bg-[var(--craft-surface)] px-2.5 py-1.5 text-xs text-[var(--craft-text)] cursor-pointer"
                      >
                        {copiedSecret ? <Check className="h-3.5 w-3.5 text-[var(--craft-lime)]" /> : <Copy className="h-3.5 w-3.5" />}
                        {copiedSecret ? 'Copied' : 'Copy'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTokenInput(mintedSecret.token);
                          setActiveApiKeyToken(mintedSecret.token);
                          pushToast(`Testing live requests with "${mintedSecret.name}".`, 'success');
                        }}
                        className="bg-[var(--craft-accent)] px-2.5 py-1.5 text-xs font-semibold text-[var(--craft-accent-ink)] cursor-pointer"
                      >
                        Use for Live Test
                      </button>
                    </div>
                  </div>
                )}

                <form onSubmit={handleMintKey} className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end">
                  <div className="md:col-span-3">
                    <label className="block font-mono text-[10px] text-[var(--craft-text-muted)] uppercase mb-1">
                      Key Name
                    </label>
                    <input
                      type="text"
                      value={newKeyName}
                      onChange={(e) => setNewKeyName(e.target.value)}
                      placeholder="e.g. Research Bot CLI"
                      aria-label="New API key name"
                      className="w-full border border-[var(--craft-border)] bg-[var(--craft-bg)] px-2.5 py-2 text-xs text-[var(--craft-text)]"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block font-mono text-[10px] text-[var(--craft-text-muted)] uppercase mb-1">
                      Role
                    </label>
                    <select
                      value={newKeyRole}
                      onChange={(e) => setNewKeyRole(e.target.value as CraftRole)}
                      aria-label="New API key role"
                      className="w-full border border-[var(--craft-border)] bg-[var(--craft-bg)] px-2.5 py-2 font-mono text-xs text-[var(--craft-text)]"
                    >
                      <option value="agent">agent</option>
                      <option value="editor">editor</option>
                      <option value="viewer">viewer</option>
                      <option value="owner">owner</option>
                    </select>
                  </div>
                  <div className="md:col-span-5">
                    <label className="block font-mono text-[10px] text-[var(--craft-text-muted)] uppercase mb-1">
                      Scopes (comma-separated)
                    </label>
                    <input
                      type="text"
                      value={newKeyScopes}
                      onChange={(e) => setNewKeyScopes(e.target.value)}
                      aria-label="New API key scopes"
                      className="w-full border border-[var(--craft-border)] bg-[var(--craft-bg)] px-2.5 py-2 font-mono text-xs text-[var(--craft-text)]"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <button
                      type="submit"
                      disabled={submitting || !newKeyName.trim()}
                      className="w-full bg-[var(--craft-accent)] px-3 py-2 text-xs font-semibold text-[var(--craft-accent-ink)] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      Mint Key
                    </button>
                  </div>
                </form>

                {keysLoading ? (
                  <p className="text-xs text-[var(--craft-text-muted)]">Loading keys...</p>
                ) : apiKeys.length === 0 ? (
                  <p className="text-xs text-[var(--craft-text-muted)]">
                    No API keys minted yet (or current role lacks Owner access to list keys).
                  </p>
                ) : (
                  <div className="overflow-x-auto border border-[var(--craft-border)]">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-[var(--craft-border)] bg-[var(--craft-surface-raised)] font-mono text-[10px] text-[var(--craft-text-muted)]">
                          <th className="px-3 py-2">Name</th>
                          <th className="px-3 py-2">Prefix</th>
                          <th className="px-3 py-2">Role</th>
                          <th className="px-3 py-2">Scopes</th>
                          <th className="px-3 py-2">Status</th>
                          <th className="px-3 py-2 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--craft-border)]">
                        {apiKeys.map((k) => (
                          <tr key={k.id}>
                            <td className="px-3 py-2 font-medium text-[var(--craft-text)]">{k.name}</td>
                            <td className="px-3 py-2 font-mono text-[11px] text-[var(--craft-text-secondary)]">
                              {k.keyPrefix}
                            </td>
                            <td className="px-3 py-2 font-mono text-[11px] text-[var(--craft-accent)] uppercase">
                              {k.role}
                            </td>
                            <td className="px-3 py-2 font-mono text-[10px] text-[var(--craft-text-muted)]">
                              {k.scopes.join(', ')}
                            </td>
                            <td className="px-3 py-2 font-mono text-[10px]">
                              <span
                                className={
                                  k.revokedAt
                                    ? 'text-[var(--craft-danger)]'
                                    : 'text-[var(--craft-lime)] font-semibold'
                                }
                              >
                                {k.revokedAt ? 'REVOKED' : 'ACTIVE'}
                              </span>
                            </td>
                            <td className="px-3 py-2 text-right">
                              {!k.revokedAt && (
                                <button
                                  type="button"
                                  onClick={() => void handleRevokeKey(k.id, k.name)}
                                  className="border border-[var(--craft-danger)]/50 px-2 py-1 font-mono text-[10px] text-[var(--craft-danger)] hover:bg-[var(--craft-danger)]/10 cursor-pointer"
                                >
                                  Revoke
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Workspace Members & Local Auth (_users) */}
              <div className="border border-[var(--craft-border)] bg-[var(--craft-surface)] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--craft-border)] pb-3">
                  <div>
                    <h2 className="font-mono text-[11px] font-semibold tracking-[0.14em] text-[var(--craft-text)] flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 text-[var(--craft-accent)]" aria-hidden="true" />
                      WORKSPACE MEMBERS & LOCAL AUTH (_users · {members.length})
                    </h2>
                    <p className="mt-0.5 text-xs text-[var(--craft-text-secondary)]">
                      Salted scrypt credentials stored in SQLite. Password hashes are never exposed to UI or OpenAPI.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAuthModalOpen(true)}
                    className="px-3 py-1.5 border border-[var(--craft-accent)] text-xs font-semibold text-[var(--craft-accent)] hover:bg-[var(--craft-accent)]/10 cursor-pointer whitespace-nowrap"
                  >
                    {authUser ? `Account: ${authUser.displayName}` : 'Sign In / Claim Owner'}
                  </button>
                </div>

                {members.length === 0 ? (
                  <p className="text-xs text-[var(--craft-text-muted)]">
                    No registered accounts yet. Click &ldquo;Sign In / Claim Owner&rdquo; to create the first Workspace Owner account.
                  </p>
                ) : (
                  <div className="overflow-x-auto border border-[var(--craft-border)]">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-[var(--craft-border)] bg-[var(--craft-surface-raised)] font-mono text-[10px] text-[var(--craft-text-muted)]">
                          <th className="px-3 py-2">Member</th>
                          <th className="px-3 py-2">Email</th>
                          <th className="px-3 py-2">Role</th>
                          <th className="px-3 py-2">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--craft-border)]">
                        {members.map((member) => (
                          <tr key={member.id}>
                            <td className="px-3 py-2 font-medium text-[var(--craft-text)]">
                              {member.displayName}
                            </td>
                            <td className="px-3 py-2 font-mono text-[11px] text-[var(--craft-text-secondary)]">
                              {member.email}
                            </td>
                            <td className="px-3 py-2">
                              <select
                                aria-label={`Role for ${member.email}`}
                                value={member.role}
                                onChange={(e) =>
                                  void handleUpdateMemberRole(member.id, e.target.value as CraftRole)
                                }
                                className="border border-[var(--craft-border)] bg-[var(--craft-bg)] px-2 py-1 font-mono text-[10px] uppercase text-[var(--craft-accent)]"
                              >
                                <option value="owner">owner</option>
                                <option value="editor">editor</option>
                                <option value="agent">agent</option>
                                <option value="viewer">viewer</option>
                              </select>
                            </td>
                            <td className="px-3 py-2 font-mono text-[10px] text-[var(--craft-lime)]">
                              {member.lastLoginAt ? 'ACTIVE' : 'REGISTERED'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Declarative Policy Matrix across Collections */}
              <div className="border border-[var(--craft-border)] bg-[var(--craft-surface)] p-4 space-y-3">
                <h2 className="font-mono text-[11px] font-semibold tracking-[0.14em] text-[var(--craft-text-muted)]">
                  COLLECTION POLICY MATRIX (OWNER EDITABLE)
                </h2>
                <div className="overflow-x-auto border border-[var(--craft-border)]">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--craft-border)] bg-[var(--craft-surface-raised)] font-mono text-[10px] text-[var(--craft-text-muted)]">
                        <th className="px-3 py-2">Collection</th>
                        <th className="px-3 py-2">List</th>
                        <th className="px-3 py-2">View</th>
                        <th className="px-3 py-2">Create</th>
                        <th className="px-3 py-2">Update</th>
                        <th className="px-3 py-2">Delete</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--craft-border)]">
                      {Array.from(manifestMap.values())
                        .filter((m) => m.kind !== 'system')
                        .map((col) => (
                          <tr key={col.name}>
                            <td className="px-3 py-2 font-mono text-[11px] font-medium text-[var(--craft-text)]">
                              {col.name}
                              {col.isCustom && (
                                <span className="ml-1.5 text-[9px] text-[var(--craft-lime)]">custom</span>
                              )}
                            </td>
                            {(['list', 'view', 'create', 'update', 'delete'] as const).map((op) => (
                              <td key={op} className="px-2 py-1.5">
                                <select
                                  aria-label={`${col.name} ${op} policy`}
                                  value={col.rules[op]}
                                  onChange={(e) =>
                                    void handleUpdateCollectionRule(
                                      col.name,
                                      op,
                                      e.target.value as CollectionPolicyRule
                                    )
                                  }
                                  className="border border-[var(--craft-border)] bg-[var(--craft-bg)] px-1.5 py-1 font-mono text-[10px] text-[var(--craft-text)]"
                                >
                                  {EDITABLE_POLICY_OPTIONS.map((rule) => (
                                    <option key={rule} value={rule}>
                                      {rule}
                                    </option>
                                  ))}
                                </select>
                              </td>
                            ))}
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'bridge' && (
            <div className="space-y-5">
              {/* Dynamic OpenAPI 3.1 Spec Card */}
              <div className="border border-[var(--craft-border)] bg-[var(--craft-surface)] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--craft-border)] pb-3">
                  <div>
                    <h2 className="font-mono text-[11px] font-semibold tracking-[0.14em] text-[var(--craft-accent)]">
                      MANIFEST-TO-OPENAPI 3.1 SPECIFICATION
                    </h2>
                    <p className="mt-0.5 text-xs text-[var(--craft-text-secondary)]">
                      Dynamically compiled from all built-in and custom collection manifests (excluding sensitive credential collections).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadOpenApi}
                    disabled={!openApiSummary?.rawSpec}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[var(--craft-accent)] text-[var(--craft-accent-ink)] text-xs font-semibold disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download /api/openapi.json
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 font-mono text-xs">
                  <div className="border border-[var(--craft-border)] bg-[var(--craft-bg)] p-3">
                    <span className="block text-[10px] text-[var(--craft-text-muted)]">SPEC VERSION</span>
                    <span className="text-[var(--craft-text)] font-semibold">
                      OpenAPI {openApiSummary?.version ?? '3.1.0'}
                    </span>
                  </div>
                  <div className="border border-[var(--craft-border)] bg-[var(--craft-bg)] p-3">
                    <span className="block text-[10px] text-[var(--craft-text-muted)]">REST ENDPOINTS</span>
                    <span className="text-[var(--craft-lime)] font-semibold">
                      {openApiSummary?.pathCount ?? 0} paths
                    </span>
                  </div>
                  <div className="border border-[var(--craft-border)] bg-[var(--craft-bg)] p-3">
                    <span className="block text-[10px] text-[var(--craft-text-muted)]">JSON SCHEMAS</span>
                    <span className="text-[var(--craft-accent)] font-semibold">
                      {openApiSummary?.schemaCount ?? 0} schemas
                    </span>
                  </div>
                </div>

                <div className="border border-[var(--craft-border)] bg-[var(--craft-bg)] p-3 font-mono text-[11px] text-[var(--craft-text-secondary)] overflow-x-auto">
                  <span className="text-[var(--craft-text-muted)] block mb-1">
                    # Example REST query for active collection ({manifest.name}):
                  </span>
                  <code>
                    curl -H &quot;Authorization: Bearer craft_live_...&quot;
                    &quot;/api/collections/{manifest.name}/records?workspaceId={activeWorkspace.id}&quot;
                  </code>
                </div>
              </div>

              {/* Live Policy-Enforced MCP Tool Bridge */}
              <div className="border border-[var(--craft-border)] bg-[var(--craft-surface)] p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--craft-border)] pb-3">
                  <div>
                    <h2 className="font-mono text-[11px] font-semibold tracking-[0.14em] text-[var(--craft-text)] flex items-center gap-1.5">
                      <Terminal className="h-3.5 w-3.5 text-[var(--craft-lime)]" aria-hidden="true" />
                      EXTERNAL AGENT MCP BRIDGE (/api/mcp/tools · /api/mcp/call)
                    </h2>
                    <p className="mt-0.5 text-xs text-[var(--craft-text-secondary)]">
                      Model Context Protocol HTTP tools enforced by CRAFT RBAC policies. Writes always stage human-gated approvals.
                    </p>
                  </div>
                  <span className="font-mono text-[10px] text-[var(--craft-lime)]">
                    {mcpTools.length} tools exposed
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                  <div className="md:col-span-5 space-y-1.5">
                    {mcpTools.map((tool) => {
                      const selected = selectedMcpTool === tool.name;
                      return (
                        <button
                          key={tool.name}
                          type="button"
                          onClick={() => handleSelectMcpTool(tool.name)}
                          className={`block w-full text-left p-2.5 border cursor-pointer ${
                            selected
                              ? 'border-[var(--craft-accent)] bg-[var(--craft-surface-raised)]'
                              : 'border-[var(--craft-border)] bg-[var(--craft-bg)] hover:border-[var(--craft-border-strong)]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-semibold text-[var(--craft-text)]">
                              {tool.name}
                            </span>
                            <span className="font-mono text-[9px] uppercase text-[var(--craft-accent)]">
                              {tool.requiredScope}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] text-[var(--craft-text-secondary)] leading-snug">
                            {tool.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  <form onSubmit={handleRunMcpTool} className="md:col-span-7 space-y-3">
                    <div>
                      <label
                        htmlFor="mcp-args-json"
                        className="block font-mono text-[10px] text-[var(--craft-text-muted)] mb-1"
                      >
                        TOOL ARGUMENTS JSON ({selectedMcpTool})
                      </label>
                      <textarea
                        id="mcp-args-json"
                        rows={6}
                        value={mcpArgsText}
                        onChange={(e) => setMcpArgsText(e.target.value)}
                        className="w-full border border-[var(--craft-border)] bg-[var(--craft-bg)] p-2.5 font-mono text-xs text-[var(--craft-text)]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={mcpRunning}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-[var(--craft-accent)] text-[var(--craft-accent-ink)] text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                    >
                      <Play className="h-3.5 w-3.5" />
                      {mcpRunning ? 'Invoking MCP Tool...' : `Run ${selectedMcpTool}`}
                    </button>

                    {mcpResult && (
                      <div className="border border-[var(--craft-border)] bg-[var(--craft-bg)] p-3">
                        <p className="font-mono text-[10px] text-[var(--craft-lime)] mb-1.5">
                          MCP RESPONSE PAYLOAD
                        </p>
                        <pre className="font-mono text-[11px] text-[var(--craft-text-secondary)] max-h-[260px] overflow-auto whitespace-pre-wrap">
                          {mcpResult}
                        </pre>
                      </div>
                    )}
                  </form>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Record Inspector Modal */}
      <Modal
        open={Boolean(inspectedRecord)}
        title={`Inspect ${manifest.singularLabel}`}
        subtitle={`Collection "${manifest.name}" · SQL table "${manifest.tableName}"`}
        onClose={() => setInspectedRecord(null)}
      >
        {inspectedRecord && (
          <ManifestInspectorView
            manifest={manifest}
            record={inspectedRecord}
            footer={
              <div className="flex items-center justify-end gap-2 pt-2">
                {canUpdate && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = inspectedRecord;
                      setInspectedRecord(null);
                      setEditingRecord(target);
                    }}
                    className="px-3.5 py-2 bg-[var(--craft-accent)] text-[var(--craft-accent-ink)] text-xs font-semibold cursor-pointer"
                  >
                    Edit Record
                  </button>
                )}
              </div>
            }
          />
        )}
      </Modal>

      {/* Create Record Modal */}
      <Modal
        open={createOpen}
        title={`New ${manifest.singularLabel}`}
        subtitle={`Validated against @craft/manifest "${manifest.name}" contract before writing to MikroORM.`}
        onClose={() => setCreateOpen(false)}
      >
        <ManifestForm
          key={`create-${manifest.name}`}
          manifest={manifest}
          mode="create"
          submitting={submitting}
          onSubmit={handleCreate}
          onCancel={() => setCreateOpen(false)}
        />
      </Modal>

      {/* Edit Record Modal */}
      <Modal
        open={Boolean(editingRecord)}
        title={`Edit ${manifest.singularLabel}`}
        subtitle={editingRecord ? `Record ID: ${String(editingRecord.id)}` : undefined}
        onClose={() => setEditingRecord(null)}
      >
        {editingRecord && (
          <ManifestForm
            key={`edit-${manifest.name}-${String(editingRecord.id)}`}
            manifest={manifest}
            mode="edit"
            initialValues={editingRecord}
            submitting={submitting}
            onSubmit={handleUpdate}
            onCancel={() => setEditingRecord(null)}
          />
        )}
      </Modal>

      {/* Custom Runtime Collection Builder Modal */}
      <Modal
        open={builderMode !== null}
        title={
          builderMode === 'edit'
            ? `Edit Custom Collection · ${manifest.label}`
            : 'Create Runtime Custom Collection'
        }
        subtitle="Define fields, relation targets, and declarative access policies stored in SQLite _collections."
        maxWidthClass="max-w-2xl"
        onClose={() => setBuilderMode(null)}
      >
        {builderMode && (
          <CustomCollectionBuilder
            mode={builderMode}
            initialManifest={builderMode === 'edit' ? manifest : undefined}
            availableRelationCollections={availableRelationTargets}
            submitting={submitting}
            onSubmit={handleSaveCustomCollection}
            onCancel={() => setBuilderMode(null)}
          />
        )}
      </Modal>

      {/* Import JSON Snapshot Modal */}
      <Modal
        open={importOpen}
        title={`Import JSON into "${manifest.name}"`}
        subtitle="Paste a JSON array of records or a previously exported CRAFT collection snapshot."
        onClose={() => setImportOpen(false)}
      >
        <form onSubmit={handleImportJson} className="space-y-3">
          <textarea
            rows={9}
            value={importJsonText}
            onChange={(e) => setImportJsonText(e.target.value)}
            aria-label="JSON records to import"
            className="w-full border border-[var(--craft-border-strong)] bg-[var(--craft-bg)] p-3 font-mono text-xs text-[var(--craft-text)]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setImportOpen(false)}
              className="border border-[var(--craft-border-strong)] px-3 py-2 text-xs text-[var(--craft-text-secondary)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="bg-[var(--craft-accent)] px-4 py-2 text-xs font-semibold text-[var(--craft-accent-ink)] disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Importing...' : 'Import Records'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
