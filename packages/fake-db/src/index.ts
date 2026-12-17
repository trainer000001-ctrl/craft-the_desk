import type { WorkspaceData } from '@craft/types';
import { SEED_WORKSPACES } from './seedWorkspaces';

export { SEED_WORKSPACES };

export const FAKE_DB_METADATA = {
  catalog: 'craft-fake-db',
  version: '1.0.0',
  workspaceIds: SEED_WORKSPACES.map((ws) => ws.id),
} as const;

export function cloneSeedWorkspaces(): WorkspaceData[] {
  return structuredClone(SEED_WORKSPACES);
}

export function getSeedWorkspaceById(id: string): WorkspaceData | null {
  const found = SEED_WORKSPACES.find((ws) => ws.id === id);
  return found ? structuredClone(found) : null;
}
