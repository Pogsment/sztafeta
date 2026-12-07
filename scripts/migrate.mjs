// Applies the SQL migrations from ./drizzle to a PostgreSQL database (e.g. production Supabase).
//
//   MIGRATION_DATABASE_URL=postgres://... npm run db:migrate
//
// MIGRATION_DATABASE_URL is preferred (Supabase: the direct or session-pooler connection string);
// DATABASE_URL is used when it is not set. The local embedded database (PGlite) does not need
// this script: it is migrated automatically when the app starts.
import path from "node:path";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const url = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
if (!url) {
  console.error("Set MIGRATION_DATABASE_URL (or DATABASE_URL) to the PostgreSQL connection string.");
  process.exit(1);
}

// One connection, no prepared statements (works through the Supabase transaction pooler too).
const client = postgres(url, { max: 1, prepare: false, onnotice: () => {} });
try {
  await migrate(drizzle(client), { migrationsFolder: path.join(process.cwd(), "drizzle") });
  console.log("Migrations applied.");
} catch (error) {
  console.error("Migration failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await client.end();
}
