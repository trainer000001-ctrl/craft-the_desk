import type { WorkspaceData } from '@craft/types';

export interface HybridRetrievalHit {
  id: string;
  kind: 'knowledge' | 'project' | 'source';
  title: string;
  subtitle: string;
  score: number;
  lexicalScore: number;
  vectorScore: number;
  graphBoost: number;
  matchedTerms: string[];
  excerpt: string;
  relatedTitles: string[];
  sourceIds: string[];
}

export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  if (!a.length || !b.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom <= 0) return 0;
  return dot / denom;
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'are', 'was',
  'were', 'how', 'what', 'why', 'when', 'where', 'does', 'can', 'our', 'your',
  'yang', 'dan', 'untuk', 'dengan', 'dari', 'pada', 'ini', 'itu', 'apa', 'bagaimana',
]);

export function tokenizeQuery(text: string): string[] {
  return Array.from(
    new Set(
      text
        .toLowerCase()
        .replace(/[^a-z0-9\s_-]/g, ' ')
        .split(/\s+/)
        .map((t) => t.trim())
        .filter((t) => t.length >= 2 && !STOP_WORDS.has(t))
    )
  );
}

function countOccurrences(haystack: string, term: string): number {
  if (!haystack || !term) return 0;
  let count = 0;
  let idx = 0;
  while ((idx = haystack.indexOf(term, idx)) !== -1) {
    count += 1;
    idx += term.length;
  }
  return count;
}

function bm25TermScore(tf: number, docLen: number, avgDocLen: number, df: number, totalDocs: number): number {
  if (tf <= 0) return 0;
  const k1 = 1.5;
  const b = 0.75;
  const idf = Math.log(1 + (totalDocs - df + 0.5) / (df + 0.5));
  const denom = tf + k1 * (1 - b + b * (docLen / Math.max(1, avgDocLen)));
  return idf * ((tf * (k1 + 1)) / Math.max(0.0001, denom));
}

interface IndexedDoc {
  id: string;
  kind: 'knowledge' | 'project' | 'source';
  title: string;
  subtitle: string;
  titleLower: string;
  tagsLower: string;
  bodyLower: string;
  excerpt: string;
  sourceIds: string[];
  length: number;
}

export function runHybridGraphRetrieval(
  workspace: WorkspaceData,
  query: string,
  limit = 8,
  vectorScores?: ReadonlyMap<string, number>
): HybridRetrievalHit[] {
  const terms = tokenizeQuery(query);
  const docs: IndexedDoc[] = [
    ...workspace.knowledge.map((k) => {
      const claimsText = k.claims.map((c) => c.statement).join(' ');
      const bodyLower = `${k.summary} ${k.content} ${claimsText}`.toLowerCase();
      return {
        id: k.id,
        kind: 'knowledge' as const,
        title: k.title,
        subtitle: `${k.category} · ${k.verifiedStatus}`,
        titleLower: k.title.toLowerCase(),
        tagsLower: k.tags.join(' ').toLowerCase(),
        bodyLower,
        excerpt: k.summary.slice(0, 240),
        sourceIds: k.sourceIds,
        length: bodyLower.split(/\s+/).length,
      };
    }),
    ...workspace.projects.map((p) => {
      const bodyLower = `${p.description} ${p.currentState} ${p.architectureContext} ${p.goals.join(' ')}`.toLowerCase();
      return {
        id: p.id,
        kind: 'project' as const,
        title: p.name,
        subtitle: `project ${p.code} · ${p.status}`,
        titleLower: `${p.code} ${p.name}`.toLowerCase(),
        tagsLower: p.dependencies.join(' ').toLowerCase(),
        bodyLower,
        excerpt: p.currentState.slice(0, 240),
        sourceIds: p.sourceIds,
        length: bodyLower.split(/\s+/).length,
      };
    }),
    ...workspace.sources.map((s) => {
      const bodyLower = `${s.origin} ${s.excerpt} ${s.rawContent}`.toLowerCase();
      return {
        id: s.id,
        kind: 'source' as const,
        title: s.title,
        subtitle: `source · ${s.type}`,
        titleLower: s.title.toLowerCase(),
        tagsLower: s.type.toLowerCase(),
        bodyLower,
        excerpt: s.excerpt.slice(0, 240),
        sourceIds: [s.id],
        length: bodyLower.split(/\s+/).length,
      };
    }),
  ];

  if (docs.length === 0) return [];

  const totalDocs = docs.length;
  const avgDocLen = docs.reduce((acc, d) => acc + d.length, 0) / totalDocs;

  // Compute document frequency per query term
  const dfMap = new Map<string, number>();
  for (const term of terms) {
    let df = 0;
    for (const d of docs) {
      if (d.titleLower.includes(term) || d.tagsLower.includes(term) || d.bodyLower.includes(term)) {
        df += 1;
      }
    }
    dfMap.set(term, df);
  }

  // Pass 1: BM25 weighted lexical score
  const lexicalMap = new Map<string, { score: number; matched: string[] }>();
  for (const doc of docs) {
    if (terms.length === 0) {
      lexicalMap.set(doc.id, { score: doc.kind === 'knowledge' ? 1 : 0.6, matched: [] });
      continue;
    }
    let score = 0;
    const matched: string[] = [];
    for (const term of terms) {
      const df = dfMap.get(term) ?? 1;
      const titleHits = countOccurrences(doc.titleLower, term);
      const tagHits = countOccurrences(doc.tagsLower, term);
      const bodyHits = countOccurrences(doc.bodyLower, term);
      const weightedTf = titleHits * 3.2 + tagHits * 2.4 + bodyHits;
      if (weightedTf > 0) {
        matched.push(term);
        score += bm25TermScore(weightedTf, doc.length, avgDocLen, df, totalDocs);
      }
    }
    if (query.trim().length > 2 && doc.titleLower.includes(query.trim().toLowerCase())) {
      score += 2.5;
    }
    lexicalMap.set(doc.id, { score, matched });
  }

  // Pass 2: 1-hop Graph Neighborhood propagation from top lexical/vector anchors
  const titleById = new Map<string, string>(docs.map((d) => [d.id, d.title]));
  const graphBoostMap = new Map<string, number>();
  const relatedTitlesMap = new Map<string, Set<string>>();

  const anchorCandidates = docs
    .map((d) => ({
      id: d.id,
      strength: (lexicalMap.get(d.id)?.score ?? 0) + Math.max(0, vectorScores?.get(d.id) ?? 0) * 4,
    }))
    .filter((a) => a.strength > 0)
    .sort((a, b) => b.strength - a.strength)
    .slice(0, 4);

  for (const anchor of anchorCandidates) {
    for (const edge of workspace.edges) {
      const neighborId =
        edge.sourceId === anchor.id ? edge.targetId : edge.targetId === anchor.id ? edge.sourceId : null;
      if (!neighborId) continue;
      const propagated = Math.min(2.2, anchor.strength * 0.35);
      graphBoostMap.set(neighborId, (graphBoostMap.get(neighborId) ?? 0) + propagated);
      const relSet = relatedTitlesMap.get(neighborId) ?? new Set<string>();
      const anchorTitle = titleById.get(anchor.id);
      if (anchorTitle) relSet.add(anchorTitle);
      relatedTitlesMap.set(neighborId, relSet);
    }
  }

  // Optional Pass 3: Reciprocal Rank Fusion when vectorScores are available
  const hasVectors = Boolean(vectorScores && vectorScores.size > 0);
  const lexRank = new Map<string, number>();
  const vecRank = new Map<string, number>();

  if (hasVectors && vectorScores) {
    Array.from(lexicalMap.entries())
      .filter(([, v]) => v.score > 0)
      .sort((a, b) => b[1].score - a[1].score)
      .forEach(([id], idx) => lexRank.set(id, idx + 1));

    Array.from(vectorScores.entries())
      .filter(([, v]) => v > 0.15)
      .sort((a, b) => b[1] - a[1])
      .forEach(([id], idx) => vecRank.set(id, idx + 1));
  }

  // Assemble final ranked hits
  const results: HybridRetrievalHit[] = docs
    .map((doc) => {
      const lex = lexicalMap.get(doc.id) ?? { score: 0, matched: [] };
      const vec = Math.max(0, vectorScores?.get(doc.id) ?? 0);
      const boost = graphBoostMap.get(doc.id) ?? 0;

      let total = lex.score + boost;
      if (hasVectors) {
        const rrfK = 25;
        const rLex = lexRank.has(doc.id) ? 1 / (rrfK + lexRank.get(doc.id)!) : 0;
        const rVec = vecRank.has(doc.id) ? 1 / (rrfK + vecRank.get(doc.id)!) : 0;
        const rrfScaled = (rLex + rVec * 1.15) * 100;
        total = Number((rrfScaled + boost * 0.65 + (lex.score > 0 ? Math.min(1.5, lex.score * 0.2) : 0)).toFixed(3));
      } else {
        total = Number(total.toFixed(3));
      }

      return {
        id: doc.id,
        kind: doc.kind,
        title: doc.title,
        subtitle: doc.subtitle,
        score: total,
        lexicalScore: Number(lex.score.toFixed(3)),
        vectorScore: Number(vec.toFixed(3)),
        graphBoost: Number(boost.toFixed(3)),
        matchedTerms: lex.matched,
        excerpt: doc.excerpt,
        relatedTitles: Array.from(relatedTitlesMap.get(doc.id) ?? []),
        sourceIds: doc.sourceIds,
      };
    })
    .filter((hit) => hit.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  return results;
}

export function buildGroundedContextSnippets(
  workspace: WorkspaceData,
  query: string,
  limit = 10,
  vectorScores?: ReadonlyMap<string, number>
): { snippets: string[]; hits: HybridRetrievalHit[] } {
  const hits = runHybridGraphRetrieval(workspace, query, limit, vectorScores);
  const snippets = hits.map((hit) => {
    const graphNote =
      hit.relatedTitles.length > 0 ? ` | Connected via graph to: ${hit.relatedTitles.join(', ')}` : '';
    const vecNote = hit.vectorScore > 0 ? ` | semantic=${hit.vectorScore}` : '';
    return `[${hit.title}] (${hit.kind}, id=${hit.id}, score=${hit.score}${vecNote}${graphNote}): ${hit.excerpt}`;
  });
  return { snippets, hits };
}
