// Fails with a helpful message when an environment variable is missing, so that
// `npm run test:postgres` / `npm run test:e2e:postgres` cannot silently fall back to PGlite.
//
//   node scripts/require-env.mjs TEST_DATABASE_URL
const missing = process.argv.slice(2).filter((name) => !process.env[name]?.trim());
if (missing.length > 0) {
  console.error(
    `Set ${missing.join(", ")} to a PostgreSQL server, e.g. postgres://postgres:postgres@localhost:5432/postgres ` +
      "(the tests create and drop their own databases there).",
  );
  process.exit(1);
}
