import type { GraphEdge, KnowledgeItem, WorkspaceData } from '@craft/types';

export interface WikilinkMention {
  raw: string;
  targetTitle: string;
  alias?: string;
  snippet: string;
}

export interface ActiveWikilinkQuery {
  query: string;
  startIndex: number;
  endIndex: number;
}

export interface LiveBacklinkEntry {
  id: string;
  sourcePageId: string;
  sourcePageTitle: string;
  kind: 'wikilink' | 'graph_edge';
  relation: string;
  snippet: string;
}

const WIKILINK_RE = /\[\[([^\]|\n]+?)(?:\|([^\]\n]+?))?\]\]/g;

export function extractWikilinks(markdown: string): WikilinkMention[] {
  const mentions: WikilinkMention[] = [];
  if (!markdown) return mentions;

  const lines = markdown.split(/\r?\n/);
  for (const line of lines) {
    let match: RegExpExecArray | null;
    WIKILINK_RE.lastIndex = 0;
    while ((match = WIKILINK_RE.exec(line)) !== null) {
      const targetTitle = match[1].trim();
      const alias = match[2]?.trim();
      if (!targetTitle) continue;
      mentions.push({
        raw: match[0],
        targetTitle,
        alias,
        snippet: line.trim().slice(0, 180),
      });
    }
  }
  return mentions;
}

export function findActiveWikilinkQuery(
  text: string,
  caretIndex: number
): ActiveWikilinkQuery | null {
  if (caretIndex < 2 || caretIndex > text.length) return null;
  const before = text.slice(0, caretIndex);
  const openIdx = before.lastIndexOf('[[');
  if (openIdx === -1) return null;
  const fragment = before.slice(openIdx + 2);
  if (fragment.includes(']]') || fragment.includes('\n')) return null;
  return {
    query: fragment,
    startIndex: openIdx,
    endIndex: caretIndex,
  };
}

export function resolveKnowledgeByWikilink(
  pages: readonly KnowledgeItem[],
  targetTitle: string
): KnowledgeItem | undefined {
  const norm = targetTitle.trim().toLowerCase();
  if (!norm) return undefined;
  return pages.find(
    (p) => p.title.trim().toLowerCase() === norm || p.slug.trim().toLowerCase() === norm
  );
}

export function resolveLiveBacklinks(
  workspace: WorkspaceData,
  targetPageId: string
): LiveBacklinkEntry[] {
  const targetPage = workspace.knowledge.find((k) => k.id === targetPageId);
  if (!targetPage) return [];

  const entries: LiveBacklinkEntry[] = [];
  const seenKeys = new Set<string>();
  const targetTitleLower = targetPage.title.trim().toLowerCase();
  const targetSlugLower = targetPage.slug.trim().toLowerCase();

  // 1. Inline [[wikilink]] mentions across all other knowledge pages
  for (const page of workspace.knowledge) {
    if (page.id === targetPageId) continue;
    const mentions = extractWikilinks(page.content);
    for (const m of mentions) {
      const norm = m.targetTitle.toLowerCase();
      if (norm === targetTitleLower || norm === targetSlugLower) {
        const key = `wl:${page.id}:${m.snippet}`;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);
        entries.push({
          id: key,
          sourcePageId: page.id,
          sourcePageTitle: page.title,
          kind: 'wikilink',
          relation: 'inline [[wikilink]]',
          snippet: m.snippet,
        });
      }
    }
  }

  // 2. Explicit graph edges targeting this page
  for (const edge of workspace.edges) {
    if (edge.targetId !== targetPageId) continue;
    const sourceTitle =
      workspace.knowledge.find((k) => k.id === edge.sourceId)?.title ??
      workspace.projects.find((p) => p.id === edge.sourceId)?.name ??
      workspace.sources.find((s) => s.id === edge.sourceId)?.title ??
      edge.sourceId;
    entries.push({
      id: `edge:${edge.id}`,
      sourcePageId: edge.sourceId,
      sourcePageTitle: sourceTitle,
      kind: 'graph_edge',
      relation: edge.relation.replace(/_/g, ' '),
      snippet: edge.evidenceNote,
    });
  }

  return entries;
}

export function findMissingWikilinkEdges(
  workspace: WorkspaceData,
  sourcePageId: string,
  markdown: string
): Array<Omit<GraphEdge, 'id' | 'createdAt'>> {
  const sourcePage = workspace.knowledge.find((k) => k.id === sourcePageId);
  if (!sourcePage) return [];

  const mentions = extractWikilinks(markdown);
  const missing: Array<Omit<GraphEdge, 'id' | 'createdAt'>> = [];
  const addedTargets = new Set<string>();

  for (const mention of mentions) {
    const target = resolveKnowledgeByWikilink(workspace.knowledge, mention.targetTitle);
    if (!target || target.id === sourcePageId || addedTargets.has(target.id)) continue;

    const alreadyLinked = workspace.edges.some(
      (e) => e.sourceId === sourcePageId && e.targetId === target.id && e.relation === 'references'
    );
    if (alreadyLinked) continue;

    addedTargets.add(target.id);
    missing.push({
      sourceId: sourcePageId,
      sourceKind: sourcePage.category === 'person' ? 'person' : sourcePage.category === 'decision' ? 'decision' : 'knowledge',
      targetId: target.id,
      targetKind: target.category === 'person' ? 'person' : target.category === 'decision' ? 'decision' : 'knowledge',
      relation: 'references',
      evidenceNote: `Referenced via [[${mention.targetTitle}]] in "${sourcePage.title}".`,
    });
  }

  return missing;
}
