import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3100);
const baseURL = `http://localhost:${PORT}`;

// The end-to-end suite runs against the production build (`next start`). By default it uses a
// fresh in-memory embedded database (PGlite), so every run starts from an empty state and needs
// no external services. Set E2E_SKIP_BUILD=1 when `npm run build` has already been run (CI does this).
const startCommand = `npm run start -- --port ${PORT}`;

// `npm run test:e2e:postgres`: with E2E_DATABASE_URL pointing at a PostgreSQL server (any database
// on it, e.g. postgres://postgres:postgres@localhost:5432/postgres) the app uses a freshly created
// database there instead, reached through a proxy that refuses pipelined queries the way the
// Supabase transaction pooler does (tests/postgres/e2e-database.mjs).
const postgresUrl = process.env.E2E_DATABASE_URL?.trim();
const PROXY_PORT = Number(process.env.E2E_PG_PROXY_PORT ?? 5499);
const E2E_DATABASE = "sztafeta_e2e";

function appDatabaseUrl(adminUrl: string): string {
  const url = new URL(adminUrl);
  url.hostname = "127.0.0.1";
  url.port = String(PROXY_PORT);
  url.pathname = `/${E2E_DATABASE}`;
  return url.toString();
}

const databaseServer = postgresUrl
  ? [
      {
        command: "node tests/postgres/e2e-database.mjs",
        port: PROXY_PORT,
        timeout: 60_000,
        reuseExistingServer: false,
        stdout: "pipe" as const,
        env: { E2E_DATABASE_URL: postgresUrl, E2E_DATABASE_NAME: E2E_DATABASE, E2E_PG_PROXY_PORT: String(PROXY_PORT) },
      },
    ]
  : [];

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    locale: "pl-PL",
    timezoneId: "Europe/Warsaw",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    ...databaseServer,
    {
      command: process.env.E2E_SKIP_BUILD ? startCommand : `npm run build && ${startCommand}`,
      url: `${baseURL}/api/health`,
      timeout: 300_000,
      reuseExistingServer: false,
      stdout: "pipe",
      env: {
        PGLITE_DATA_DIR: "memory://",
        DATABASE_URL: postgresUrl ? appDatabaseUrl(postgresUrl) : "",
        CRON_SECRET: "e2e-cron-secret",
      },
    },
  ],
});
