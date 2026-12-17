import fs from 'fs';
import path from 'path';
import { defineConfig } from '@mikro-orm/sqlite';
import { SeedManager } from '@mikro-orm/seeder';
import { CRAFT_ENTITIES } from './entities';

export interface CraftOrmOptions {
  dbName?: string;
  debug?: boolean;
}

const DEFAULT_DATA_DIR = '.craft-data';
const DEFAULT_DB_FILE = 'craft.sqlite';

export function resolveDbName(explicitDbName?: string): string {
  if (explicitDbName && explicitDbName.trim()) {
    const trimmed = explicitDbName.trim();
    if (trimmed === ':memory:') return ':memory:';
    return confineDbPath(trimmed);
  }
  const envPath = process.env.CRAFT_DB_PATH?.trim();
  if (envPath === ':memory:') return ':memory:';
  if (envPath) {
    return confineDbPath(envPath);
  }
  const defaultPath = path.resolve(process.cwd(), DEFAULT_DATA_DIR, DEFAULT_DB_FILE);
  fs.mkdirSync(path.dirname(defaultPath), { recursive: true });
  return defaultPath;
}

function confineDbPath(candidate: string): string {
  const baseDir = path.resolve(process.cwd());
  const resolved = path.resolve(baseDir, candidate);
  if (resolved !== baseDir && !resolved.startsWith(baseDir + path.sep)) {
    throw new Error('CRAFT_DB_PATH must resolve inside the workspace directory.');
  }
  fs.mkdirSync(path.dirname(resolved), { recursive: true });
  return resolved;
}

export function createCraftOrmConfig(options: CraftOrmOptions = {}) {
  return defineConfig({
    dbName: resolveDbName(options.dbName),
    entities: CRAFT_ENTITIES,
    extensions: [SeedManager],
    debug: options.debug ?? false,
  });
}
