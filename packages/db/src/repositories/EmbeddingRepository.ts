import crypto from 'node:crypto';
import type { MikroORM } from '@mikro-orm/sqlite';
import { VectorEmbeddingEntity, compositePk } from '../entities';

export interface StoredVectorEntry {
  itemId: string;
  kind: 'knowledge' | 'project' | 'source';
  model: string;
  contentHash: string;
  vector: number[];
  updatedAt: string;
}

export function hashEmbeddingText(text: string): string {
  return crypto.createHash('sha256').update(text).digest('hex').slice(0, 24);
}

export class EmbeddingRepository {
  constructor(private readonly orm: MikroORM) {}

  async getWorkspaceEmbeddings(workspaceId: string): Promise<Map<string, StoredVectorEntry>> {
    const em = this.orm.em.fork();
    const rows = await em.find(VectorEmbeddingEntity, { workspaceId });
    const map = new Map<string, StoredVectorEntry>();
    for (const row of rows) {
      if (Array.isArray(row.vectorJson)) {
        map.set(String(row.itemId), {
          itemId: String(row.itemId),
          kind: row.kind as 'knowledge' | 'project' | 'source',
          model: String(row.model),
          contentHash: String(row.contentHash),
          vector: row.vectorJson as number[],
          updatedAt: String(row.updatedAt),
        });
      }
    }
    return map;
  }

  async upsertEmbeddings(
    workspaceId: string,
    entries: Array<{
      itemId: string;
      kind: 'knowledge' | 'project' | 'source';
      model: string;
      contentHash: string;
      vector: number[];
    }>
  ): Promise<number> {
    if (entries.length === 0) return 0;
    const em = this.orm.em.fork();
    const now = new Date().toISOString();
    await em.transactional(async (tx) => {
      for (const entry of entries) {
        const pk = compositePk(workspaceId, entry.itemId);
        const existing = await tx.findOne(VectorEmbeddingEntity, { pk });
        if (existing) {
          existing.kind = entry.kind;
          existing.model = entry.model;
          existing.contentHash = entry.contentHash;
          existing.vectorJson = entry.vector;
          existing.updatedAt = now;
        } else {
          tx.create(VectorEmbeddingEntity, {
            pk,
            workspaceId,
            itemId: entry.itemId,
            kind: entry.kind,
            model: entry.model,
            contentHash: entry.contentHash,
            vectorJson: entry.vector,
            updatedAt: now,
          });
        }
      }
      await tx.flush();
    });
    return entries.length;
  }

  async countWorkspaceEmbeddings(workspaceId: string): Promise<number> {
    const em = this.orm.em.fork();
    return em.count(VectorEmbeddingEntity, { workspaceId });
  }
}
