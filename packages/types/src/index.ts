export * from './craft';

export interface ToastItem {
  id: string;
  message: string;
  tone: 'neutral' | 'success' | 'warn' | 'error';
  undoAction?: () => void;
}

export interface CraftDbStats {
  engine: 'mikro-orm';
  driver: 'sqlite-fake-db';
  mode: 'memory' | 'file';
  seededAt: string;
  counts: {
    workspaces: number;
    knowledge: number;
    projects: number;
    sources: number;
    inbox: number;
    edges: number;
    agents: number;
    agentRuns: number;
    agentApprovals: number;
    activity: number;
  };
}
