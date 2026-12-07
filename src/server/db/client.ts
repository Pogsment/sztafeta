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

export async function createDatabase(config: DatabaseConfig): Promise<DatabaseHandle> {
  if (config.driver === "postgres") {
    const { default: postgres } = await import("postgres");
    const { drizzle } = await import("drizzle-orm/postgres-js");
    // Transaction-mode poolers (Supabase Supavisor, PgBouncer) do not support prepared statements.
    const client = postgres(config.url, { prepare: false, max: 3, idle_timeout: 20 });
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
