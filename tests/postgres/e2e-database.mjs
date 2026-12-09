// Database for `npm run test:e2e:postgres`, started by Playwright before the app (see
// playwright.config.ts). It recreates an empty, migrated database on the PostgreSQL server of
// E2E_DATABASE_URL and puts a pooler-like proxy in front of it that, like Supabase Supavisor
// before 2.10, stops answering a connection on which the client pipelines queries. A regression
// of the production hang therefore makes the pages time out here too, with a log line saying why.
import { recreateDatabase, startStrictPoolerProxy } from "./support.mjs";

const adminUrl = process.env.E2E_DATABASE_URL;
const database = process.env.E2E_DATABASE_NAME;
const port = Number(process.env.E2E_PG_PROXY_PORT);
if (!adminUrl || !database || !port) {
  console.error("E2E_DATABASE_URL, E2E_DATABASE_NAME and E2E_PG_PROXY_PORT are required.");
  process.exit(1);
}

const target = await recreateDatabase(adminUrl, database);
const proxy = await startStrictPoolerProxy({
  target,
  port,
  wedge: true,
  log: (message) => console.error(`[strict pooler] ${message}`),
});
console.log(`[strict pooler] database "${database}" recreated; listening on ${proxy.port}`);

const stop = async () => {
  await proxy.close();
  console.log(`[strict pooler] ${proxy.stats.queries} queries on ${proxy.stats.connections} connections, ${proxy.stats.violations} pipelined`);
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
