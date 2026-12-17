import type { Request, Response } from 'express';
import type { RealtimeEvent } from '@craft/types';

interface SseClient {
  id: string;
  workspaceId: string | null;
  res: Response;
}

class RealtimeBroker {
  private readonly clients = new Map<string, SseClient>();
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    this.heartbeatTimer = setInterval(() => {
      for (const client of this.clients.values()) {
        try {
          client.res.write(': keepalive\n\n');
        } catch {
          this.clients.delete(client.id);
        }
      }
    }, 25_000);
    if (typeof this.heartbeatTimer.unref === 'function') {
      this.heartbeatTimer.unref();
    }
  }

  subscribe(req: Request, res: Response, workspaceId: string | null): void {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const clientId = `sse-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    this.clients.set(clientId, { id: clientId, workspaceId, res });

    const welcome: RealtimeEvent = {
      id: `evt-${Date.now()}`,
      type: 'connected',
      collection: '_system',
      workspaceId,
      actor: 'System',
      timestamp: new Date().toISOString(),
    };
    res.write(`event: connected\ndata: ${JSON.stringify(welcome)}\n\n`);

    req.on('close', () => {
      this.clients.delete(clientId);
    });
  }

  broadcast(event: Omit<RealtimeEvent, 'id' | 'timestamp'>): void {
    const payload: RealtimeEvent = {
      ...event,
      id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      timestamp: new Date().toISOString(),
    };
    const serialized = `event: ${payload.type}\ndata: ${JSON.stringify(payload)}\n\n`;

    for (const client of this.clients.values()) {
      const sameScope =
        !client.workspaceId ||
        !payload.workspaceId ||
        client.workspaceId === payload.workspaceId ||
        payload.type === 'db.reset' ||
        payload.type.startsWith('collection.');
      if (!sameScope) continue;

      try {
        client.res.write(serialized);
      } catch {
        this.clients.delete(client.id);
      }
    }
  }

  getClientCount(): number {
    return this.clients.size;
  }
}

export const realtimeBroker = new RealtimeBroker();
