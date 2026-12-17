export interface DiffLine {
  type: 'context' | 'add' | 'remove';
  content: string;
  beforeLine: number | null;
  afterLine: number | null;
}

export interface SideBySideDiffRow {
  leftLine: number | null;
  leftText: string;
  leftType: 'context' | 'remove' | 'empty';
  rightLine: number | null;
  rightText: string;
  rightType: 'context' | 'add' | 'empty';
}

export interface MarkdownDiffResult {
  lines: DiffLine[];
  additions: number;
  deletions: number;
  unchanged: number;
  summary: string;
}

export function computeLineDiff(beforeText: string, afterText: string): MarkdownDiffResult {
  const a = beforeText.replace(/\r\n/g, '\n').split('\n');
  const b = afterText.replace(/\r\n/g, '\n').split('\n');

  const m = a.length;
  const n = b.length;

  // Guard pathological huge inputs with simple prefix/suffix diff fallback
  if (m * n > 250_000) {
    const fallbackLines: DiffLine[] = [
      ...a.map((content, idx) => ({ type: 'remove' as const, content, beforeLine: idx + 1, afterLine: null })),
      ...b.map((content, idx) => ({ type: 'add' as const, content, beforeLine: null, afterLine: idx + 1 })),
    ];
    return {
      lines: fallbackLines,
      additions: n,
      deletions: m,
      unchanged: 0,
      summary: `+${n} / -${m} lines`,
    };
  }

  // Standard LCS DP table
  const dp: Uint32Array[] = Array.from({ length: m + 1 }, () => new Uint32Array(n + 1));
  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
      }
    }
  }

  const lines: DiffLine[] = [];
  let i = 0;
  let j = 0;
  let additions = 0;
  let deletions = 0;
  let unchanged = 0;

  while (i < m && j < n) {
    if (a[i] === b[j]) {
      lines.push({ type: 'context', content: a[i], beforeLine: i + 1, afterLine: j + 1 });
      unchanged += 1;
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      lines.push({ type: 'remove', content: a[i], beforeLine: i + 1, afterLine: null });
      deletions += 1;
      i += 1;
    } else {
      lines.push({ type: 'add', content: b[j], beforeLine: null, afterLine: j + 1 });
      additions += 1;
      j += 1;
    }
  }

  while (i < m) {
    lines.push({ type: 'remove', content: a[i], beforeLine: i + 1, afterLine: null });
    deletions += 1;
    i += 1;
  }

  while (j < n) {
    lines.push({ type: 'add', content: b[j], beforeLine: null, afterLine: j + 1 });
    additions += 1;
    j += 1;
  }

  return {
    lines,
    additions,
    deletions,
    unchanged,
    summary: `+${additions} / -${deletions} lines`,
  };
}

export function buildSideBySideDiffRows(lines: DiffLine[]): SideBySideDiffRow[] {
  const rows: SideBySideDiffRow[] = [];
  let idx = 0;

  while (idx < lines.length) {
    const line = lines[idx];
    if (line.type === 'context') {
      rows.push({
        leftLine: line.beforeLine,
        leftText: line.content,
        leftType: 'context',
        rightLine: line.afterLine,
        rightText: line.content,
        rightType: 'context',
      });
      idx += 1;
      continue;
    }

    const removedBlock: DiffLine[] = [];
    const addedBlock: DiffLine[] = [];
    while (idx < lines.length && lines[idx].type === 'remove') {
      removedBlock.push(lines[idx]);
      idx += 1;
    }
    while (idx < lines.length && lines[idx].type === 'add') {
      addedBlock.push(lines[idx]);
      idx += 1;
    }

    const pairCount = Math.max(removedBlock.length, addedBlock.length);
    for (let k = 0; k < pairCount; k += 1) {
      const rem = removedBlock[k];
      const add = addedBlock[k];
      rows.push({
        leftLine: rem?.beforeLine ?? null,
        leftText: rem?.content ?? '',
        leftType: rem ? 'remove' : 'empty',
        rightLine: add?.afterLine ?? null,
        rightText: add?.content ?? '',
        rightType: add ? 'add' : 'empty',
      });
    }
  }

  return rows;
}
