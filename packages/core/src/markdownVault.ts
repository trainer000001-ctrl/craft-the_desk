import type {
  KnowledgeCategory,
  VaultExportBundle,
  VaultFileEntry,
  WorkspaceData,
} from '@craft/types';

const VALID_CATEGORIES = new Set<KnowledgeCategory>([
  'concept',
  'entity',
  'person',
  'organization',
  'technology',
  'project',
  'research',
  'decision',
]);

function escapeYaml(val: string): string {
  return `"${val.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, ' ')}"`;
}

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80) || 'untitled-note'
  );
}

export function exportWorkspaceToMarkdownVault(workspace: WorkspaceData): VaultExportBundle {
  const files: VaultFileEntry[] = workspace.knowledge.map((page) => {
    const tagsYaml = page.tags.length > 0 ? `[${page.tags.map((t) => escapeYaml(t)).join(', ')}]` : '[]';
    const sourcesYaml =
      page.sourceIds.length > 0 ? `[${page.sourceIds.map((s) => escapeYaml(s)).join(', ')}]` : '[]';

    const frontmatter = [
      '---',
      `id: ${escapeYaml(page.id)}`,
      `title: ${escapeYaml(page.title)}`,
      `slug: ${escapeYaml(page.slug)}`,
      `category: ${page.category}`,
      `status: ${page.verifiedStatus}`,
      `summary: ${escapeYaml(page.summary)}`,
      `tags: ${tagsYaml}`,
      `sources: ${sourcesYaml}`,
      `updated_at: ${escapeYaml(page.updatedAt)}`,
      '---',
      '',
    ].join('\n');

    return {
      path: `${page.category}/${page.slug || slugify(page.title)}.md`,
      title: page.title,
      category: page.category,
      markdown: `${frontmatter}${page.content.trim()}\n`,
    };
  });

  return {
    format: 'craft-obsidian-vault-v1',
    workspaceId: workspace.id,
    workspaceName: workspace.name,
    exportedAt: new Date().toISOString(),
    fileCount: files.length,
    files,
  };
}

export interface ParsedVaultNote {
  title: string;
  slug: string;
  category: KnowledgeCategory;
  verifiedStatus: 'verified' | 'draft' | 'contested';
  summary: string;
  tags: string[];
  content: string;
}

function stripQuotes(raw: string): string {
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).replace(/\\"/g, '"');
  }
  return trimmed;
}

export function parseMarkdownVaultFiles(
  files: Array<{ path: string; markdown: string }>
): ParsedVaultNote[] {
  const results: ParsedVaultNote[] = [];

  for (const file of files) {
    if (!file || typeof file.markdown !== 'string') continue;
    const raw = file.markdown.replace(/\r\n/g, '\n').trim();
    if (!raw) continue;

    const meta: Record<string, string> = {};
    let body = raw;

    if (raw.startsWith('---\n')) {
      const endIdx = raw.indexOf('\n---\n', 4);
      if (endIdx !== -1) {
        const fmBlock = raw.slice(4, endIdx);
        body = raw.slice(endIdx + 5).trim();
        for (const line of fmBlock.split('\n')) {
          const colon = line.indexOf(':');
          if (colon === -1) continue;
          const key = line.slice(0, colon).trim().toLowerCase();
          const val = line.slice(colon + 1).trim();
          meta[key] = val;
        }
      }
    }

    const fileBase = (file.path || 'imported-note.md')
      .split('/')
      .pop()!
      .replace(/\.md$/i, '')
      .replace(/[-_]+/g, ' ');

    const headingMatch = body.match(/^#\s+(.+)$/m);
    const title = stripQuotes(meta.title || '') || headingMatch?.[1]?.trim() || fileBase || 'Imported Note';
    const rawCategory = stripQuotes(meta.category || 'concept').toLowerCase() as KnowledgeCategory;
    const category: KnowledgeCategory = VALID_CATEGORIES.has(rawCategory) ? rawCategory : 'concept';

    const rawStatus = stripQuotes(meta.status || 'draft').toLowerCase();
    const verifiedStatus: 'verified' | 'draft' | 'contested' =
      rawStatus === 'verified' || rawStatus === 'contested' ? rawStatus : 'draft';

    let tags: string[] = [];
    if (meta.tags) {
      const cleaned = meta.tags.replace(/^\[|\]$/g, '');
      tags = cleaned
        .split(',')
        .map((t) => stripQuotes(t).trim())
        .filter(Boolean)
        .slice(0, 12);
    }

    const plainBody = body.replace(/^#+\s*/gm, '').replace(/\s+/g, ' ').trim();
    const summary = stripQuotes(meta.summary || '') || plainBody.slice(0, 220) || `Imported from ${file.path}`;

    results.push({
      title: title.slice(0, 180),
      slug: stripQuotes(meta.slug || '') || slugify(title),
      category,
      verifiedStatus,
      summary: summary.slice(0, 580),
      tags,
      content: body || `# ${title}\n\n${summary}`,
    });
  }

  return results;
}
