import type {
  ActivityEvent,
  EdgeRelationType,
  InboxItem,
  KnowledgeCategory,
  KnowledgeItem,
  ProjectDecision,
  SourceItem,
  SourceType,
  WorkspaceData,
} from '@craft/types';

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || 'untitled';
}

export function computeContentHash(input: string): string {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  const part1 = ((h1 >>> 0).toString(16)).padStart(8, '0');
  const part2 = ((h2 >>> 0).toString(16)).padStart(8, '0');
  return `sha256:${part1}${part2}`;
}

export function detectCaptureType(
  rawInput: string,
  fileName?: string
): { type: SourceType; origin: string; suggestedTitle: string } {
  const trimmed = rawInput.trim();

  if (fileName) {
    const lower = fileName.toLowerCase();
    if (lower.endsWith('.pdf')) {
      return { type: 'pdf', origin: fileName, suggestedTitle: fileName.replace(/\.pdf$/i, '') };
    }
    return {
      type: 'document',
      origin: fileName,
      suggestedTitle: fileName.replace(/\.[^.]+$/, ''),
    };
  }

  const urlMatch = trimmed.match(/https?:\/\/[^\s]+/i);
  if (urlMatch) {
    const url = urlMatch[0];
    try {
      const parsed = new URL(url);
      if (parsed.hostname.includes('github.com') || parsed.hostname.includes('gitlab.com')) {
        const repoPath = parsed.pathname.replace(/^\/|\/$/g, '');
        return {
          type: 'repository',
          origin: url,
          suggestedTitle: repoPath || parsed.hostname,
        };
      }
      if (parsed.hostname.includes('arxiv.org') || parsed.hostname.includes('doi.org')) {
        return {
          type: 'research',
          origin: url,
          suggestedTitle: `Research: ${parsed.pathname.replace(/^\//, '') || parsed.hostname}`,
        };
      }
      return {
        type: 'website',
        origin: url,
        suggestedTitle: `${parsed.hostname}${parsed.pathname !== '/' ? parsed.pathname.slice(0, 32) : ''}`,
      };
    } catch {
      // Fall through to note detection
    }
  }

  const firstLine = trimmed.split('\n')[0]?.replace(/^#+\s*/, '').trim() || 'Untitled Capture';
  const suggestedTitle = firstLine.length > 72 ? `${firstLine.slice(0, 69)}...` : firstLine;

  if (/^(meeting|transcript|interview|call):/i.test(trimmed)) {
    return { type: 'conversation', origin: 'Quick Capture · Conversation', suggestedTitle };
  }
  if (/^(paper|study|experiment|hypothesis):/i.test(trimmed)) {
    return { type: 'research', origin: 'Quick Capture · Research', suggestedTitle };
  }

  return {
    type: 'note',
    origin: 'Universal Capture',
    suggestedTitle,
  };
}

export function detectDuplicatesAndLinks(
  title: string,
  rawContent: string,
  existingKnowledge: KnowledgeItem[]
): {
  relatedIds: string[];
  duplicateWarning?: InboxItem['duplicateWarning'];
} {
  const normalizedTitle = title.toLowerCase().trim();
  const normalizedBody = `${title} ${rawContent}`.toLowerCase();
  const relatedIds: string[] = [];
  let duplicateWarning: InboxItem['duplicateWarning'];

  for (const item of existingKnowledge) {
    const itemTitleLower = item.title.toLowerCase();
    if (
      itemTitleLower === normalizedTitle ||
      (normalizedTitle.length > 8 &&
        (itemTitleLower.includes(normalizedTitle) || normalizedTitle.includes(itemTitleLower)))
    ) {
      duplicateWarning = {
        existingKnowledgeId: item.id,
        existingTitle: item.title,
        reason: `Close title overlap with canonical page "${item.title}". Consider merging instead of creating a duplicate.`,
      };
    }

    const keywords = [
      ...item.title.toLowerCase().split(/\s+/).filter((w) => w.length > 4),
      ...item.tags.map((t) => t.toLowerCase()),
    ];
    const matchCount = keywords.filter((kw) => normalizedBody.includes(kw)).length;
    if (matchCount >= 2 || normalizedBody.includes(itemTitleLower)) {
      relatedIds.push(item.id);
    }
  }

  return {
    relatedIds: Array.from(new Set(relatedIds)).slice(0, 4),
    duplicateWarning,
  };
}

export function createInboxEntry(
  workspace: WorkspaceData,
  rawInput: string,
  options?: { fileName?: string; category?: KnowledgeCategory; nowIso?: string }
): { workspace: WorkspaceData; item: InboxItem } {
  const now = options?.nowIso ?? new Date().toISOString();
  const detected = detectCaptureType(rawInput, options?.fileName);
  const analysis = detectDuplicatesAndLinks(
    detected.suggestedTitle,
    rawInput,
    workspace.knowledge
  );

  const id = `inb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const item: InboxItem = {
    id,
    title: detected.suggestedTitle,
    type: detected.type,
    origin: detected.origin,
    rawContent: rawInput.trim(),
    receivedAt: now,
    status: analysis.duplicateWarning ? 'needs_attention' : 'ready_for_review',
    suggestedCategory: options?.category ?? (detected.type === 'research' ? 'research' : 'concept'),
    aiSummary:
      rawInput.trim().length > 180
        ? `${rawInput.trim().slice(0, 177)}...`
        : rawInput.trim(),
    extractedClaims: [
      {
        statement:
          rawInput.trim().split(/[.!?\n]/)[0]?.trim() || detected.suggestedTitle,
        status: 'claim',
      },
    ],
    relatedKnowledgeIds: analysis.relatedIds,
    duplicateWarning: analysis.duplicateWarning,
  };

  const event: ActivityEvent = {
    id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    timestamp: now,
    type: 'source_indexed',
    actorName: 'You',
    actorType: 'human',
    summary: `Captured "${item.title}" to Inbox`,
    detail: `Detected as ${item.type}. Queued for review before knowledge compilation.`,
    targetType: 'inbox',
    targetId: item.id,
    targetTitle: item.title,
  };

  return {
    item,
    workspace: {
      ...workspace,
      inbox: [item, ...workspace.inbox],
      activity: [event, ...workspace.activity],
    },
  };
}

export function compileInboxItem(
  workspace: WorkspaceData,
  inboxId: string,
  overrides?: {
    title?: string;
    category?: KnowledgeCategory;
    mergeIntoKnowledgeId?: string;
    nowIso?: string;
  }
): { workspace: WorkspaceData; compiledKnowledgeId: string | null } {
  const target = workspace.inbox.find((i) => i.id === inboxId);
  if (!target) {
    return { workspace, compiledKnowledgeId: null };
  }

  const now = overrides?.nowIso ?? new Date().toISOString();
  const sourceId = `src-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
  const finalTitle = overrides?.title?.trim() || target.title;
  const finalCategory = overrides?.category ?? target.suggestedCategory;

  const newSource: SourceItem = {
    id: sourceId,
    title: finalTitle,
    type: target.type,
    origin: target.origin,
    receivedAt: target.receivedAt,
    status: 'compiled',
    integrityHash: computeContentHash(target.rawContent),
    excerpt: target.aiSummary,
    rawContent: target.rawContent,
    linkedKnowledgeIds: [],
    extractionNotes: `Compiled from Inbox entry ${target.id} on ${now.slice(0, 10)}.`,
  };

  let knowledge = [...workspace.knowledge];
  let edges = [...workspace.edges];
  let compiledKnowledgeId: string;
  let activityEvent: ActivityEvent;

  if (overrides?.mergeIntoKnowledgeId) {
    const existingIdx = knowledge.findIndex((k) => k.id === overrides.mergeIntoKnowledgeId);
    if (existingIdx === -1) {
      return { workspace, compiledKnowledgeId: null };
    }
    const existing = knowledge[existingIdx];
    compiledKnowledgeId = existing.id;
    newSource.linkedKnowledgeIds = [existing.id];

    const appendedContent = `${existing.content}\n\n### Merged Source: ${finalTitle}\n${target.rawContent}`;
    const newClaims = target.extractedClaims.map((c, idx) => ({
      id: `clm-${Date.now()}-${idx}`,
      statement: c.statement,
      status: c.status,
      sourceId,
      updatedAt: now,
    }));

    const nextVer = `v${existing.versions.length + 1}.0`;
    knowledge[existingIdx] = {
      ...existing,
      content: appendedContent,
      claims: [...existing.claims, ...newClaims],
      sourceIds: Array.from(new Set([sourceId, ...existing.sourceIds])),
      updatedAt: now,
      updatedBy: 'You (merged from Inbox)',
      versions: [
        {
          id: `ver-${Date.now()}`,
          version: nextVer,
          timestamp: now,
          author: 'You',
          authorType: 'human',
          summary: `Merged inbox source "${finalTitle}"`,
          contentSnapshot: appendedContent,
        },
        ...existing.versions,
      ],
    };

    edges.push({
      id: `edg-${Date.now()}-src`,
      sourceId,
      sourceKind: 'source',
      targetId: existing.id,
      targetKind: existing.category === 'decision' ? 'decision' : 'knowledge',
      relation: 'supports',
      evidenceNote: `Merged source evidence into ${existing.title}`,
      createdAt: now,
    });

    activityEvent = {
      id: `act-${Date.now()}-mrg`,
      timestamp: now,
      type: 'knowledge_updated',
      actorName: 'You',
      actorType: 'human',
      summary: `Merged "${finalTitle}" into ${existing.title}`,
      detail: `Added ${newClaims.length} evidence claim(s) and linked original source ${sourceId}.`,
      targetType: 'knowledge',
      targetId: existing.id,
      targetTitle: existing.title,
      secondarySourceId: sourceId,
    };
  } else {
    compiledKnowledgeId = `knw-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    newSource.linkedKnowledgeIds = [compiledKnowledgeId];

    const markdownBody = `## Overview\n${target.aiSummary}\n\n## Captured Material\n${target.rawContent}`;
    const createdItem: KnowledgeItem = {
      id: compiledKnowledgeId,
      slug: slugify(finalTitle),
      title: finalTitle,
      category: finalCategory,
      summary: target.aiSummary,
      content: markdownBody,
      claims: target.extractedClaims.map((c, idx) => ({
        id: `clm-${Date.now()}-${idx}`,
        statement: c.statement,
        status: c.status,
        sourceId,
        updatedAt: now,
      })),
      sourceIds: [sourceId],
      projectIds: [],
      tags: [finalCategory, target.type],
      favorite: false,
      verifiedStatus: 'draft',
      createdAt: now,
      updatedAt: now,
      updatedBy: 'You',
      versions: [
        {
          id: `ver-${Date.now()}`,
          version: 'v1.0',
          timestamp: now,
          author: 'You',
          authorType: 'human',
          summary: 'Compiled from Inbox capture',
          contentSnapshot: markdownBody,
        },
      ],
    };

    knowledge = [createdItem, ...knowledge];

    edges.push({
      id: `edg-${Date.now()}-src`,
      sourceId,
      sourceKind: 'source',
      targetId: compiledKnowledgeId,
      targetKind: finalCategory === 'decision' ? 'decision' : 'knowledge',
      relation: 'supports',
      evidenceNote: `Original source provenance for ${finalTitle}`,
      createdAt: now,
    });

    for (const relId of target.relatedKnowledgeIds) {
      edges.push({
        id: `edg-${Date.now()}-${relId}`,
        sourceId: compiledKnowledgeId,
        sourceKind: 'knowledge',
        targetId: relId,
        targetKind: 'knowledge',
        relation: 'references',
        evidenceNote: `Linked during Inbox review of "${finalTitle}"`,
        createdAt: now,
      });
    }

    activityEvent = {
      id: `act-${Date.now()}-cmp`,
      timestamp: now,
      type: 'knowledge_created',
      actorName: 'You',
      actorType: 'human',
      summary: `Compiled "${finalTitle}" into Knowledge`,
      detail: `Created canonical ${finalCategory} page with ${target.relatedKnowledgeIds.length} graph link(s).`,
      targetType: 'knowledge',
      targetId: compiledKnowledgeId,
      targetTitle: finalTitle,
      secondarySourceId: sourceId,
    };
  }

  const updatedInbox = workspace.inbox.filter((i) => i.id !== inboxId);

  return {
    compiledKnowledgeId,
    workspace: {
      ...workspace,
      knowledge,
      sources: [newSource, ...workspace.sources],
      inbox: updatedInbox,
      edges,
      activity: [activityEvent, ...workspace.activity],
    },
  };
}

export function applyAgentApproval(
  workspace: WorkspaceData,
  approvalId: string,
  decision: 'approved' | 'rejected',
  nowIso?: string,
  overrideAfterSnapshot?: string
): WorkspaceData {
  const approval = workspace.agentApprovals.find((a) => a.id === approvalId);
  if (!approval || approval.status !== 'pending') {
    return workspace;
  }

  const now = nowIso ?? new Date().toISOString();
  const updatedApprovals = workspace.agentApprovals.map((a) =>
    a.id === approvalId
      ? {
          ...a,
          status: decision,
          afterSnapshot: overrideAfterSnapshot ?? a.afterSnapshot,
        }
      : a
  );

  let knowledge = [...workspace.knowledge];
  let edges = [...workspace.edges];
  let agents = [...workspace.agents];

  const targetPage = knowledge.find((k) => k.id === approval.targetKnowledgeId);
  const targetTitle = targetPage?.title ?? approval.title;

  if (decision === 'approved') {
    if (approval.actionType === 'append_knowledge' && targetPage) {
      const updatedContent =
        overrideAfterSnapshot !== undefined
          ? overrideAfterSnapshot
          : approval.afterSnapshot && approval.afterSnapshot.trim().length > 0
            ? approval.afterSnapshot
            : `${targetPage.content}\n\n### Agent Synthesis (${approval.agentName})\n${approval.proposedContent}`;
      knowledge = knowledge.map((k) =>
        k.id === targetPage.id
          ? {
              ...k,
              content: updatedContent,
              updatedAt: now,
              updatedBy: `${approval.agentName} (approved by You)`,
              versions: [
                {
                  id: `ver-${Date.now()}`,
                  version: `v${k.versions.length + 1}.0`,
                  timestamp: now,
                  author: approval.agentName,
                  authorType: 'agent',
                  summary: approval.title,
                  contentSnapshot: updatedContent,
                },
                ...k.versions,
              ],
            }
          : k
      );
      if (
        approval.secondaryKnowledgeId &&
        approval.secondaryKnowledgeId !== targetPage.id &&
        !edges.some(
          (e) =>
            e.sourceId === targetPage.id &&
            e.targetId === approval.secondaryKnowledgeId
        )
      ) {
        edges = [
          {
            id: `edg-${Date.now()}-agt`,
            sourceId: targetPage.id,
            sourceKind: 'knowledge',
            targetId: approval.secondaryKnowledgeId,
            targetKind: 'knowledge',
            relation: approval.proposedRelation ?? 'references',
            evidenceNote: approval.rationale,
            createdAt: now,
          },
          ...edges,
        ];
      }
    } else if (
      approval.actionType === 'create_link' &&
      approval.secondaryKnowledgeId
    ) {
      const rel: EdgeRelationType = approval.proposedRelation ?? 'supports';
      edges = [
        {
          id: `edg-${Date.now()}-agt`,
          sourceId: approval.targetKnowledgeId,
          sourceKind: 'knowledge',
          targetId: approval.secondaryKnowledgeId,
          targetKind: 'knowledge',
          relation: rel,
          evidenceNote: approval.rationale,
          createdAt: now,
        },
        ...edges,
      ];
    } else if (approval.actionType === 'flag_conflict' && targetPage) {
      knowledge = knowledge.map((k) =>
        k.id === targetPage.id
          ? {
              ...k,
              verifiedStatus: 'contested',
              claims: [
                {
                  id: `clm-${Date.now()}-cnf`,
                  statement: approval.proposedContent,
                  status: 'claim',
                  updatedAt: now,
                },
                ...k.claims,
              ],
              updatedAt: now,
              updatedBy: `${approval.agentName} (conflict approved)`,
            }
          : k
      );
    }

    agents = agents.map((ag) =>
      ag.id === approval.agentId
        ? {
            ...ag,
            status: 'completed',
            writeOpsTotal: ag.writeOpsTotal + 1,
            lastUpdate: now,
          }
        : ag
    );
  } else {
    agents = agents.map((ag) =>
      ag.id === approval.agentId
        ? { ...ag, status: 'idle', lastUpdate: now }
        : ag
    );
  }

  const event: ActivityEvent = {
    id: `act-${Date.now()}-apv`,
    timestamp: now,
    type: 'human_approval',
    actorName: 'You',
    actorType: 'human',
    summary:
      decision === 'approved'
        ? `Approved ${approval.agentName} proposal: ${approval.title}`
        : `Rejected ${approval.agentName} proposal: ${approval.title}`,
    detail: approval.rationale,
    targetType: 'knowledge',
    targetId: approval.targetKnowledgeId,
    targetTitle,
  };

  return {
    ...workspace,
    knowledge,
    edges,
    agents,
    agentApprovals: updatedApprovals,
    activity: [event, ...workspace.activity],
  };
}

export function toggleProjectTask(
  workspace: WorkspaceData,
  projectId: string,
  taskId: string,
  nowIso?: string
): WorkspaceData {
  const now = nowIso ?? new Date().toISOString();
  const project = workspace.projects.find((p) => p.id === projectId);
  if (!project) return workspace;

  const task = project.tasks.find((t) => t.id === taskId);
  if (!task) return workspace;

  const nextStatus = task.status === 'done' ? 'open' : 'done';

  const projects = workspace.projects.map((p) =>
    p.id === projectId
      ? {
          ...p,
          lastActivityAt: now,
          tasks: p.tasks.map((t) =>
            t.id === taskId ? { ...t, status: nextStatus as 'open' | 'done' } : t
          ),
        }
      : p
  );

  const event: ActivityEvent = {
    id: `act-${Date.now()}-tsk`,
    timestamp: now,
    type: 'project_updated',
    actorName: 'You',
    actorType: 'human',
    summary: `${nextStatus === 'done' ? 'Completed' : 'Reopened'} task "${task.title}"`,
    detail: `Updated inside project ${project.name} (${project.code}).`,
    targetType: 'project',
    targetId: project.id,
    targetTitle: project.name,
  };

  return {
    ...workspace,
    projects,
    activity: [event, ...workspace.activity],
  };
}

export function addProjectDecision(
  workspace: WorkspaceData,
  projectId: string,
  decision: Omit<ProjectDecision, 'id' | 'date'>,
  nowIso?: string
): WorkspaceData {
  const now = nowIso ?? new Date().toISOString();
  const project = workspace.projects.find((p) => p.id === projectId);
  if (!project) return workspace;

  const newDecision: ProjectDecision = {
    id: `dec-${Date.now()}`,
    date: now.slice(0, 10),
    ...decision,
  };

  const projects = workspace.projects.map((p) =>
    p.id === projectId
      ? {
          ...p,
          lastActivityAt: now,
          decisions: [newDecision, ...p.decisions],
        }
      : p
  );

  const event: ActivityEvent = {
    id: `act-${Date.now()}-dec`,
    timestamp: now,
    type: 'decision_recorded',
    actorName: 'You',
    actorType: 'human',
    summary: `Recorded decision "${decision.title}"`,
    detail: decision.rationale,
    targetType: 'project',
    targetId: project.id,
    targetTitle: project.name,
  };

  return {
    ...workspace,
    projects,
    activity: [event, ...workspace.activity],
  };
}

export interface SearchHit {
  id: string;
  kind: 'knowledge' | 'project' | 'source' | 'inbox';
  title: string;
  subtitle: string;
  snippet: string;
}

export function searchWorkspace(workspace: WorkspaceData, query: string): SearchHit[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];

  const hits: SearchHit[] = [];

  for (const k of workspace.knowledge) {
    if (
      k.title.toLowerCase().includes(q) ||
      k.summary.toLowerCase().includes(q) ||
      k.content.toLowerCase().includes(q) ||
      k.tags.some((t) => t.toLowerCase().includes(q))
    ) {
      hits.push({
        id: k.id,
        kind: 'knowledge',
        title: k.title,
        subtitle: `Knowledge · ${k.category}`,
        snippet: k.summary,
      });
    }
  }

  for (const p of workspace.projects) {
    if (
      p.name.toLowerCase().includes(q) ||
      p.code.toLowerCase().includes(q) ||
      p.description.toLowerCase().includes(q) ||
      p.architectureContext.toLowerCase().includes(q)
    ) {
      hits.push({
        id: p.id,
        kind: 'project',
        title: p.name,
        subtitle: `Project · ${p.code}`,
        snippet: p.description,
      });
    }
  }

  for (const s of workspace.sources) {
    if (
      s.title.toLowerCase().includes(q) ||
      s.origin.toLowerCase().includes(q) ||
      s.excerpt.toLowerCase().includes(q)
    ) {
      hits.push({
        id: s.id,
        kind: 'source',
        title: s.title,
        subtitle: `Source · ${s.type}`,
        snippet: s.excerpt,
      });
    }
  }

  for (const i of workspace.inbox) {
    if (i.title.toLowerCase().includes(q) || i.rawContent.toLowerCase().includes(q)) {
      hits.push({
        id: i.id,
        kind: 'inbox',
        title: i.title,
        subtitle: `Inbox · ${i.status.replace(/_/g, ' ')}`,
        snippet: i.aiSummary,
      });
    }
  }

  return hits.slice(0, 18);
}

export function filterActivityEvents(
  events: ActivityEvent[],
  filters: {
    query?: string;
    actorType?: 'all' | 'human' | 'agent';
    eventType?: ActivityEvent['type'] | 'all';
    daysWindow?: number | 'all';
    nowMs?: number;
  }
): ActivityEvent[] {
  const q = (filters.query ?? '').trim().toLowerCase();
  const now = filters.nowMs ?? Date.now();

  return events.filter((ev) => {
    if (filters.actorType && filters.actorType !== 'all' && ev.actorType !== filters.actorType) {
      return false;
    }
    if (filters.eventType && filters.eventType !== 'all' && ev.type !== filters.eventType) {
      return false;
    }
    if (filters.daysWindow && filters.daysWindow !== 'all') {
      const ts = Date.parse(ev.timestamp);
      if (!Number.isNaN(ts)) {
        const diffDays = (now - ts) / (1000 * 60 * 60 * 24);
        if (diffDays > filters.daysWindow) return false;
      }
    }
    if (q) {
      const haystack = `${ev.summary} ${ev.detail} ${ev.actorName} ${ev.targetTitle}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}
