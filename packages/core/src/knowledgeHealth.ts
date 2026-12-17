import type {
  KnowledgeHealthIssue,
  KnowledgeHealthReport,
  WorkspaceData,
} from '@craft/types';
import { extractWikilinks } from './wikilinks';

const DOMAIN_STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'are', 'was',
  'were', 'have', 'has', 'been', 'will', 'should', 'must', 'only', 'using',
  'system', 'workspace', 'data', 'page', 'note', 'craft', 'knowledge', 'model',
]);

function extractKeyTerms(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 4 && !DOMAIN_STOP_WORDS.has(t))
  );
}

function hasNumericConflict(a: string, b: string): { aVal: string; bVal: string } | null {
  const numRegex = /\b\d+(?:\.\d+)?\s*(?:ms|s|kb|mb|gb|%|x|fps|hz|days|hours|min)\b/gi;
  const matchesA = a.match(numRegex) ?? [];
  const matchesB = b.match(numRegex) ?? [];
  if (matchesA.length === 0 || matchesB.length === 0) return null;

  for (const ma of matchesA) {
    const unitA = ma.replace(/[\d.\s]+/g, '').toLowerCase();
    for (const mb of matchesB) {
      const unitB = mb.replace(/[\d.\s]+/g, '').toLowerCase();
      if (unitA === unitB && ma.toLowerCase() !== mb.toLowerCase()) {
        return { aVal: ma, bVal: mb };
      }
    }
  }
  return null;
}

export function analyzeKnowledgeHealth(workspace: WorkspaceData): KnowledgeHealthReport {
  const issues: KnowledgeHealthIssue[] = [];
  const totalPages = workspace.knowledge.length;
  if (totalPages === 0) {
    return {
      score: 100,
      totalPages: 0,
      verifiedRatio: 100,
      orphanCount: 0,
      unresolvedLinkCount: 0,
      unverifiedClaimCount: 0,
      contradictionCount: 0,
      staleDraftCount: 0,
      issues: [],
    };
  }

  const knownTitlesLower = new Set(workspace.knowledge.map((k) => k.title.toLowerCase()));
  const knownSlugsLower = new Set(workspace.knowledge.map((k) => k.slug.toLowerCase()));

  // Build degree map from edges + wikilinks
  const connectionCount = new Map<string, number>();
  for (const edge of workspace.edges) {
    connectionCount.set(edge.sourceId, (connectionCount.get(edge.sourceId) ?? 0) + 1);
    connectionCount.set(edge.targetId, (connectionCount.get(edge.targetId) ?? 0) + 1);
  }

  const pageByTitle = new Map(workspace.knowledge.map((k) => [k.title.toLowerCase(), k]));
  const pageById = new Map(workspace.knowledge.map((k) => [k.id, k]));

  let unresolvedLinkCount = 0;
  let unverifiedClaimCount = 0;
  let staleDraftCount = 0;

  for (const page of workspace.knowledge) {
    // 1. Check wikilinks
    const mentions = extractWikilinks(page.content);
    const seenMissing = new Set<string>();
    for (const m of mentions) {
      const norm = m.targetTitle.toLowerCase();
      const matched = pageByTitle.get(norm) ?? workspace.knowledge.find((k) => k.slug.toLowerCase() === norm);
      if (matched) {
        connectionCount.set(page.id, (connectionCount.get(page.id) ?? 0) + 1);
        connectionCount.set(matched.id, (connectionCount.get(matched.id) ?? 0) + 1);
      } else if (!knownTitlesLower.has(norm) && !knownSlugsLower.has(norm) && !seenMissing.has(norm)) {
        seenMissing.add(norm);
        unresolvedLinkCount += 1;
        issues.push({
          id: `health-redlink-${page.id}-${norm.slice(0, 20)}`,
          kind: 'unresolved_wikilink',
          severity: 'medium',
          title: `Unresolved [[${m.targetTitle}]]`,
          detail: `"${page.title}" references [[${m.targetTitle}]], which has no canonical page yet.`,
          pageId: page.id,
          pageTitle: page.title,
          missingWikilinkTitle: m.targetTitle,
        });
      }
    }

    // 2. Check unverified / unsourced claims
    const unsourcedClaims = page.claims.filter((c) => c.status !== 'verified' || !c.sourceId);
    if (unsourcedClaims.length > 0) {
      unverifiedClaimCount += unsourcedClaims.length;
      issues.push({
        id: `health-claims-${page.id}`,
        kind: 'unverified_claim',
        severity: page.sourceIds.length === 0 ? 'high' : 'low',
        title: `${unsourcedClaims.length} unverified claim${unsourcedClaims.length > 1 ? 's' : ''}`,
        detail: `"${page.title}" has claims awaiting source verification: "${unsourcedClaims[0].statement.slice(0, 90)}"`,
        pageId: page.id,
        pageTitle: page.title,
      });
    }

    // 3. Check draft / contested status
    if (page.verifiedStatus === 'draft' || page.verifiedStatus === 'contested') {
      staleDraftCount += 1;
      issues.push({
        id: `health-status-${page.id}`,
        kind: 'stale_draft',
        severity: page.verifiedStatus === 'contested' ? 'high' : 'low',
        title: page.verifiedStatus === 'contested' ? `Contested page: ${page.title}` : `Draft awaiting review`,
        detail:
          page.verifiedStatus === 'contested'
            ? `"${page.title}" is marked contested and requires reconciliation against canonical sources.`
            : `"${page.title}" is still in draft status and not yet promoted to verified knowledge.`,
        pageId: page.id,
        pageTitle: page.title,
      });
    }
  }

  // 4. Orphan pages (0 graph edges & 0 wikilink connections)
  let orphanCount = 0;
  for (const page of workspace.knowledge) {
    if ((connectionCount.get(page.id) ?? 0) === 0) {
      orphanCount += 1;
      issues.push({
        id: `health-orphan-${page.id}`,
        kind: 'orphan_page',
        severity: 'medium',
        title: `Orphan page: ${page.title}`,
        detail: `"${page.title}" has zero graph edges or [[wikilink]] connections to the rest of the workspace.`,
        pageId: page.id,
        pageTitle: page.title,
      });
    }
  }

  // 5. Contradiction radar: explicit contradicts edges + numeric/polarity claim clashes
  let contradictionCount = 0;
  const flaggedPairs = new Set<string>();

  for (const edge of workspace.edges) {
    if (edge.relation === 'contradicts') {
      const src = pageById.get(edge.sourceId);
      const tgt = pageById.get(edge.targetId);
      if (src && tgt) {
        const pairKey = [src.id, tgt.id].sort().join('::');
        if (!flaggedPairs.has(pairKey)) {
          flaggedPairs.add(pairKey);
          contradictionCount += 1;
          issues.push({
            id: `health-contradict-edge-${edge.id}`,
            kind: 'potential_contradiction',
            severity: 'high',
            title: `Explicit contradiction: ${src.title} ↔ ${tgt.title}`,
            detail: edge.evidenceNote || 'Graph edge flags a conflicting claim between these pages.',
            pageId: src.id,
            pageTitle: src.title,
            secondaryPageId: tgt.id,
            secondaryPageTitle: tgt.title,
          });
        }
      }
    }
  }

  for (let i = 0; i < workspace.knowledge.length; i += 1) {
    for (let j = i + 1; j < workspace.knowledge.length; j += 1) {
      const a = workspace.knowledge[i];
      const b = workspace.knowledge[j];
      const pairKey = [a.id, b.id].sort().join('::');
      if (flaggedPairs.has(pairKey)) continue;

      const textA = `${a.title} ${a.summary} ${a.claims.map((c) => c.statement).join(' ')}`;
      const textB = `${b.title} ${b.summary} ${b.claims.map((c) => c.statement).join(' ')}`;
      const termsA = extractKeyTerms(textA);
      const termsB = extractKeyTerms(textB);
      let overlap = 0;
      for (const term of termsA) {
        if (termsB.has(term)) overlap += 1;
      }
      if (overlap >= 3) {
        const numClash = hasNumericConflict(textA, textB);
        if (numClash) {
          flaggedPairs.add(pairKey);
          contradictionCount += 1;
          issues.push({
            id: `health-contradict-num-${a.id}-${b.id}`,
            kind: 'potential_contradiction',
            severity: 'high',
            title: `Metric divergence (${numClash.aVal} vs ${numClash.bVal})`,
            detail: `"${a.title}" cites ${numClash.aVal} while related page "${b.title}" cites ${numClash.bVal}. Run Critic review to verify.`,
            pageId: a.id,
            pageTitle: a.title,
            secondaryPageId: b.id,
            secondaryPageTitle: b.title,
          });
        }
      }
    }
  }

  const verifiedCount = workspace.knowledge.filter((k) => k.verifiedStatus === 'verified').length;
  const verifiedRatio = Math.round((verifiedCount / totalPages) * 100);

  // Score calculation: start at 100, deduct bounded penalties
  const penalty =
    contradictionCount * 10 +
    orphanCount * 8 +
    unresolvedLinkCount * 5 +
    Math.min(18, unverifiedClaimCount * 3) +
    Math.min(15, staleDraftCount * 4);
  const score = Math.max(15, Math.min(100, 100 - penalty));

  // Sort high -> medium -> low severity
  const sevRank = { high: 0, medium: 1, low: 2 };
  issues.sort((a, b) => sevRank[a.severity] - sevRank[b.severity]);

  return {
    score,
    totalPages,
    verifiedRatio,
    orphanCount,
    unresolvedLinkCount,
    unverifiedClaimCount,
    contradictionCount,
    staleDraftCount,
    issues,
  };
}
