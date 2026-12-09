import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POSTGRES_CLIENT_OPTIONS } from "@/server/db/client";
import { createScratchDatabase, startStrictPoolerProxy } from "../postgres/support.mjs";
import { createTestEnv, testDatabaseUrl, type TestEnv } from "../helpers/test-env";

/**
 * Regression test for the production hang on Vercel + Supabase: server-rendered pages run several
 * queries at once, postgres.js pipelined them on its busy connections, and the Supabase transaction
 * pooler (Supavisor < 2.10) never answers pipelined queries. Runs only against a real PostgreSQL
 * server (`npm run test:postgres`), through a proxy that detects pipelining.
 */
describe.skipIf(!testDatabaseUrl)("PostgreSQL behind a transaction pooler", () => {
  let env: TestEnv;

  beforeAll(async () => {
    env = await createTestEnv();
  });
  afterAll(() => env?.handle.close());

  it("the proxy detects pipelining (control: postgres.js with its default max_pipeline)", async () => {
    const scratch = await createScratchDatabase(testDatabaseUrl!);
    const proxy = await startStrictPoolerProxy({ target: scratch.url });
    const { max_pipeline: _ignored, ...options } = POSTGRES_CLIENT_OPTIONS;
    const sql = postgres(proxy.url, options);
    try {
      const results = await Promise.all(Array.from({ length: 12 }, (_, i) => sql`select ${i}::int as i, pg_sleep(0.02)`));
      expect(results.map(([row]) => row!.i)).toEqual(Array.from({ length: 12 }, (_, i) => i));
      expect(proxy.stats.violations).toBeGreaterThan(0);
    } finally {
      await sql.end();
      await proxy.close();
      await scratch.drop();
    }
  });

  it("a page's concurrent reads are never pipelined by the application's driver configuration", async () => {
    const { user, projectId } = await env.services.demo.createDemoAccount("203.0.113.10");
    const { services } = env;
    const before = env.handle.proxy!.stats.queries;

    // What /projects/[projectId] does at once: generateMetadata, the layout and the page each
    // load the project, tasks and sprints; the header lists the user's projects.
    const renders = await Promise.all(
      Array.from({ length: 3 }, () =>
        Promise.all([
          services.projects.get(projectId, user.id),
          services.tasks.list(projectId, user.id),
          services.sprints.list(projectId, user.id),
          services.projects.listMembers(projectId, user.id),
          services.projects.listForUser(user.id),
        ]),
      ),
    );

    for (const [project, tasks, sprints, members, projects] of renders) {
      expect(project.name).toBe("Rezerwacja sal wydziałowych");
      expect(tasks).toHaveLength(16);
      expect(sprints).toHaveLength(3);
      expect(members).toHaveLength(4);
      expect(projects.map((p) => p.id)).toEqual([projectId]);
    }
    expect(env.handle.proxy!.stats.queries - before).toBeGreaterThanOrEqual(30);
    expect(env.handle.proxy!.stats.violations).toBe(0);
  });
});
