import path from "node:path";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";

/**
 * Database factory.
 *
 * The rest of the application only sees the `Database` type (a Drizzle Postgres database).
 * Which driver backs it is decided here, once, from the environment:
 *
 *  - `DATABASE_URL` set  -> real PostgreSQL through postgres.js (e.g. Supabase via the
 *                           transaction-mode pooler, hence `prepare: false`).
 *  - `DATABASE_URL` unset -> PGlite, an embedded WASM build of Postgres. Zero setup for local
 *                           development and tests; migrations are applied automatically.
 */
export type Database = PgDatabase<PgQueryResultHKT>;

export type DatabaseConfig =
  | { driver: "postgres"; url: string }
  | { driver: "pglite"; /** Directory for persistent data or "memory://" for an in-memory database. */ dataDir: string };

export const MIGRATIONS_FOLDER = path.join(process.cwd(), "drizzle");

export function resolveDatabaseConfig(env: NodeJS.ProcessEnv = process.env): DatabaseConfig {
  const url = env.DATABASE_URL?.trim();
  if (url) return { driver: "postgres", url };
  return { driver: "pglite", dataDir: env.PGLITE_DATA_DIR?.trim() || path.join(process.cwd(), ".data", "pglite") };
}

export interface DatabaseHandle {
  db: Database;
  driver: DatabaseConfig["driver"];
  close: () => Promise<void>;
}

/**
 * postgres.js options for the production driver. Every entry here matters for running behind the
 * Supabase transaction pooler (Supavisor, port 6543):
 *
 *  - `prepare: false`: transaction-mode poolers do not support named prepared statements.
 *  - `max_pipeline: 1`: postgres.js 4 pipelines queries (sends the next one before the previous
 *    one has been answered) whenever all `max` connections are busy, which happens on every
 *    server-rendered page because the layout, `generateMetadata` and the page query concurrently.
 *    Supavisor before 2.10 never answers pipelined queries in transaction mode (see "Connection
 *    poolers" in the postgres.js README), so those pages hung forever and the wedged connections
 *    then hung every later request too. With 1 there is at most one query in flight per
 *    connection; additional queries wait in the pool's queue instead.
 *  - `query_timeout`: if the pooler ever stops answering anyway, the query rejects with
 *    `QUERY_TIMEOUT` (an error page) and the connection is replaced, instead of the function
 *    hanging until the platform kills it. It is in seconds and stays below the 60 s Vercel limit.
 *  - `connect_timeout`: fail fast when the pooler cannot be reached (the default is 30 s).
 *
 * Exported so that a unit test can pin these values.
 */
export const POSTGRES_CLIENT_OPTIONS = {
  prepare: false,
  max: 3,
  max_pipeline: 1,
  idle_timeout: 20,
  connect_timeout: 10,
  query_timeout: 20,
} as const;

export async function createDatabase(config: DatabaseConfig): Promise<DatabaseHandle> {
  if (config.driver === "postgres") {
    const { default: postgres } = await import("postgres");
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const client = postgres(config.url, { ...POSTGRES_CLIENT_OPTIONS, onnotice: () => {} });
    return { db: drizzle(client), driver: "postgres", close: () => client.end() };
  }

  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const inMemory = config.dataDir === "memory://";
  if (!inMemory) {
    const { mkdirSync } = await import("node:fs");
    mkdirSync(config.dataDir, { recursive: true });
  }
  const client = inMemory ? new PGlite() : new PGlite(config.dataDir);
  const db = drizzle(client);
  await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  return { db, driver: "pglite", close: () => client.close() };
}

// A single connection (pool) per server process. Stored on globalThis so that hot module
// reloading in development does not open a second PGlite instance on the same data directory.
const globalForDb = globalThis as unknown as { __sztafetaDb?: Promise<DatabaseHandle> };

export function getDatabaseHandle(): Promise<DatabaseHandle> {
  if (!globalForDb.__sztafetaDb) {
    globalForDb.__sztafetaDb = createDatabase(resolveDatabaseConfig()).catch((error: unknown) => {
      globalForDb.__sztafetaDb = undefined;
      throw error;
    });
  }
  return globalForDb.__sztafetaDb;
}

export async function getDatabase(): Promise<Database> {
  return (await getDatabaseHandle()).db;
}
