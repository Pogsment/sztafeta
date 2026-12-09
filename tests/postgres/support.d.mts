export function withDatabase(url: string, database: string): string;

export function recreateDatabase(adminUrl: string, database: string): Promise<string>;

export function dropDatabase(adminUrl: string, database: string): Promise<void>;

export function createScratchDatabase(
  adminUrl: string,
  prefix?: string,
): Promise<{ url: string; database: string; drop: () => Promise<void> }>;

export interface StrictPoolerProxy {
  /** `target` with host and port pointing at the proxy. */
  url: string;
  port: number;
  stats: {
    connections: number;
    /** Parse and simple Query messages seen. */
    queries: number;
    /** Queries sent while an earlier query on the same connection was still unanswered. */
    violations: number;
    /** Connections that switched to TLS and could not be inspected. */
    encrypted: number;
  };
  close: () => Promise<void>;
}

export function startStrictPoolerProxy(options: {
  /** PostgreSQL URL of the real server. */
  target: string;
  port?: number;
  host?: string;
  wedge?: boolean;
  log?: (message: string) => void;
}): Promise<StrictPoolerProxy>;
