import { createDatabase, type DatabaseHandle } from "@/server/db/client";
import { createScratchDatabase, startStrictPoolerProxy, type StrictPoolerProxy } from "../postgres/support.mjs";
import { createServices, type Services } from "@/server/container";
import type { PasswordHasher } from "@/server/auth/password";
import { RecordingChangePublisher } from "@/server/realtime/change-publisher";
import type { SignupPolicy } from "@/domain/signup-limits";

/** Fast, deterministic stand-in for bcrypt in tests that are not about password hashing. */
export const plainTextHasher: PasswordHasher = {
  hash: async (plain) => `plain:${plain}`,
  verify: async (plain, hash) => hash === `plain:${plain}`,
};

/** A controllable clock. */
export class TestClock {
  constructor(private current: Date = new Date("2026-12-07T10:00:00Z")) {}
  now = (): Date => new Date(this.current);
  set(date: Date | string): void {
    this.current = new Date(date);
  }
  advance(ms: number): void {
    this.current = new Date(this.current.getTime() + ms);
  }
}

export interface TestEnv {
  handle: DatabaseHandle & { proxy?: StrictPoolerProxy };
  services: Services;
  events: RecordingChangePublisher;
  clock: TestClock;
}

/**
 * Fresh database with all migrations applied, plus a service container.
 *
 * By default an in-memory PGlite. With TEST_DATABASE_URL set (`npm run test:postgres`) a new
 * database on that PostgreSQL server instead, used with the production driver configuration and
 * through a proxy that flags pipelined queries, which the Supabase transaction pooler never
 * answers (see src/server/db/client.ts). Closing the environment fails if any were sent.
 */
export async function createTestEnv(options: { hasher?: PasswordHasher; signupPolicy?: SignupPolicy } = {}): Promise<TestEnv> {
  const handle = await createTestDatabase();
  const events = new RecordingChangePublisher();
  const clock = new TestClock();
  const services = createServices(handle.db, { events, now: clock.now, hasher: options.hasher ?? plainTextHasher, signupPolicy: options.signupPolicy });
  return { handle, services, events, clock };
}

/** The PostgreSQL server used instead of PGlite, if any. */
export const testDatabaseUrl = process.env.TEST_DATABASE_URL?.trim() || null;

/** A database handle as in createTestEnv, plus the pipelining statistics of the proxy (PostgreSQL only). */
export async function createTestDatabase(): Promise<DatabaseHandle & { proxy?: StrictPoolerProxy }> {
  if (!testDatabaseUrl) return createDatabase({ driver: "pglite", dataDir: "memory://" });

  const scratch = await createScratchDatabase(testDatabaseUrl);
  const proxy = await startStrictPoolerProxy({ target: scratch.url });
  const handle = await createDatabase({ driver: "postgres", url: proxy.url });
  return {
    ...handle,
    proxy,
    close: async () => {
      await handle.close();
      await proxy.close();
      await scratch.drop();
      if (proxy.stats.violations > 0) {
        throw new Error(`${proxy.stats.violations} queries were pipelined; the Supabase transaction pooler would never answer them.`);
      }
    },
  };
}

let counter = 0;

/** A distinct client address per call, so helper-created users never share a sign-up limit. */
export function uniqueTestIp(): string {
  counter += 1;
  return `10.${(counter >> 16) & 255}.${(counter >> 8) & 255}.${counter & 255}`;
}

export async function registerUser(services: Services, name = "Test User") {
  const ip = uniqueTestIp();
  const result = await services.auth.register({ name, email: `user${counter}-${Date.now()}@example.com`, password: "tajne-haslo-123" }, ip);
  return result.user;
}
