import { defineConfig } from "drizzle-kit";

// Used only by `npm run db:generate` to produce SQL migrations from src/server/db/schema.ts.
// Migrations are applied by scripts/migrate.mjs (production) or automatically on startup (PGlite).
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/server/db/schema.ts",
  out: "./drizzle",
  strict: true,
  verbose: true,
});
