import { describe, expect, it } from "vitest";
import { POSTGRES_CLIENT_OPTIONS } from "@/server/db/client";

// The production driver talks to the Supabase transaction pooler; see the comment on
// POSTGRES_CLIENT_OPTIONS and tests/integration/postgres-pooler.test.ts.
describe("PostgreSQL client options", () => {
  it("never pipelines queries (Supavisor before 2.10 does not answer pipelined queries)", () => {
    expect(POSTGRES_CLIENT_OPTIONS.max_pipeline).toBe(1);
  });

  it("does not use prepared statements (transaction-mode pooler)", () => {
    expect(POSTGRES_CLIENT_OPTIONS.prepare).toBe(false);
  });

  it("gives up on a query that gets no answer well before the serverless function limit", () => {
    expect(POSTGRES_CLIENT_OPTIONS.query_timeout).toBeGreaterThan(0);
    expect(POSTGRES_CLIENT_OPTIONS.query_timeout).toBeLessThan(60);
  });
});
