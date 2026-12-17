import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '../../..');

const ALLOWED_IMPORTS: Record<string, string[]> = {
  'packages/types': [],
  'packages/manifest': ['@craft/types'],
  'packages/design-tokens': [],
  'packages/graph': ['@craft/types'],
  'packages/core': ['@craft/types', '@craft/manifest'],
  'packages/fake-db': ['@craft/types'],
  'packages/ui': ['@craft/types', '@craft/manifest', '@craft/design-tokens'],
  'packages/db': ['@craft/types', '@craft/manifest', '@craft/fake-db'],
  'packages/ai': ['@craft/types', '@craft/core'],
  'apps/web': ['@craft/types', '@craft/manifest', '@craft/graph', '@craft/core', '@craft/design-tokens', '@craft/ui'],
  'apps/api': ['@craft/types', '@craft/manifest', '@craft/core', '@craft/db', '@craft/ai'],
};

function collectTsFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTsFiles(full));
    } else if (
      (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) &&
      !entry.name.endsWith('.test.ts')
    ) {
      results.push(full);
    }
  }
  return results;
}

test('Monorepo enforces strict DAG package boundaries with zero forbidden cross-layer imports', () => {
  const importRe = /from\s+['"](@craft\/[a-z0-9-]+)(?:\/[^'"]*)?['"]/g;
  const violations: string[] = [];

  for (const [workspaceRel, allowed] of Object.entries(ALLOWED_IMPORTS)) {
    const srcDir = path.join(ROOT_DIR, workspaceRel, 'src');
    const files = collectTsFiles(srcDir);
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      let match: RegExpExecArray | null;
      while ((match = importRe.exec(content)) !== null) {
        const importedPkg = match[1];
        if (!allowed.includes(importedPkg)) {
          const relFile = path.relative(ROOT_DIR, file);
          violations.push(`${relFile} imports forbidden package "${importedPkg}" (allowed: [${allowed.join(', ')}])`);
        }
      }
    }
  }

  assert.deepEqual(violations, [], `Package boundary violations detected:\n${violations.join('\n')}`);
});
