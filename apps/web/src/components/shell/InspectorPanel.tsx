import { ArrowUpRight, Network, X } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { getCollectionManifest } from '@craft/manifest';
import { ManifestInspectorView } from '@craft/ui';

export function InspectorPanel() {
  const { activeWorkspace, inspector, openInspector, navigate } = useWorkspace();

  if (!inspector) return null;

  const knowledge =
    inspector.kind === 'knowledge'
      ? activeWorkspace.knowledge.find((k) => k.id === inspector.id) ?? null
      : null;
  const source =
    inspector.kind === 'source'
      ? activeWorkspace.sources.find((s) => s.id === inspector.id) ?? null
      : null;
  const project =
    inspector.kind === 'project'
      ? activeWorkspace.projects.find((p) => p.id === inspector.id) ?? null
      : null;
  const agent =
    inspector.kind === 'agent'
      ? activeWorkspace.agents.find((a) => a.id === inspector.id) ?? null
      : null;

  const collectionKey =
    inspector.kind === 'knowledge'
      ? 'knowledge'
      : inspector.kind === 'source'
        ? 'sources'
        : inspector.kind === 'project'
          ? 'projects'
          : 'agents';

  const manifest = getCollectionManifest(collectionKey);
  const record = (knowledge ?? source ?? project ?? agent) as Record<string, unknown> | null;

  const relatedEdges = activeWorkspace.edges.filter(
    (e) => e.sourceId === inspector.id || e.targetId === inspector.id
  );

  const resolveLabel = (id: string) =>
    activeWorkspace.knowledge.find((k) => k.id === id)?.title ??
    activeWorkspace.projects.find((p) => p.id === id)?.name ??
    activeWorkspace.sources.find((s) => s.id === id)?.title ??
    id;

  return (
    <aside
      aria-label="Context inspector panel"
      className="fixed inset-y-0 right-0 z-40 w-[320px] max-w-[90vw] border-l border-[var(--craft-border)] bg-[var(--craft-surface)] xl:static xl:z-auto xl:w-[320px] shrink-0 flex flex-col shadow-2xl xl:shadow-none"
    >
      <div className="flex h-16 items-center justify-between px-4 border-b border-[var(--craft-border)] shrink-0">
        <span className="font-mono text-[11px] tracking-[0.14em] text-[var(--craft-text-muted)]">
          INSPECTOR · {inspector.kind.toUpperCase()}
        </span>
        <button
          type="button"
          onClick={() => openInspector(null)}
          aria-label="Close context inspector"
          className="p-1.5 text-[var(--craft-text-secondary)] hover:text-[var(--craft-text)] hover:bg-[var(--craft-surface-raised)] cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5 text-xs">
        {/* Contextual Primary Actions */}
        {knowledge && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                navigate('knowledge_detail', { knowledgeId: knowledge.id });
                openInspector(null);
              }}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[var(--craft-accent)] text-[var(--craft-accent-ink)] font-semibold cursor-pointer whitespace-nowrap"
            >
              Open Page
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                navigate('graph', { graphFocusId: knowledge.id });
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-[var(--craft-border-strong)] text-[var(--craft-text)] hover:bg-[var(--craft-surface-raised)] cursor-pointer whitespace-nowrap"
            >
              <Network className="h-3.5 w-3.5" />
              Graph
            </button>
          </div>
        )}

        {project && (
          <button
            type="button"
            onClick={() => {
              navigate('projects', { projectId: project.id });
              openInspector(null);
            }}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[var(--craft-accent)] text-[var(--craft-accent-ink)] font-semibold cursor-pointer whitespace-nowrap"
          >
            Open Project Context
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        )}

        {/* Manifest-Driven Record Inspector */}
        {manifest && record ? (
          <ManifestInspectorView manifest={manifest} record={record} />
        ) : (
          <p className="text-[var(--craft-text-muted)]">Selected record is no longer in this workspace.</p>
        )}

        {/* Stored Graph Relationships */}
        <div className="border-t border-[var(--craft-border)] pt-4">
          <p className="font-mono text-[10px] tracking-[0.12em] text-[var(--craft-text-muted)] mb-2">
            CONNECTIONS ({relatedEdges.length})
          </p>
          {relatedEdges.length === 0 ? (
            <p className="text-[var(--craft-text-muted)]">No stored graph edges yet.</p>
          ) : (
            <div className="space-y-2">
              {relatedEdges.map((edge) => {
                const otherId = edge.sourceId === inspector.id ? edge.targetId : edge.sourceId;
                return (
                  <div
                    key={edge.id}
                    className="border border-[var(--craft-border)] bg-[var(--craft-surface-raised)] p-2.5"
                  >
                    <p className="font-mono text-[10px] text-[var(--craft-lime)]">
                      {edge.relation.replace(/_/g, ' ')}
                    </p>
                    <p className="mt-0.5 font-medium text-[var(--craft-text)]">
                      {resolveLabel(otherId)}
                    </p>
                    <p className="mt-1 text-[11px] text-[var(--craft-text-muted)]">
                      {edge.evidenceNote}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
