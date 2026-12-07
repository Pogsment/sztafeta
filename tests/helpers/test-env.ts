import { createDatabase, type DatabaseHandle } from "@/server/db/client";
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
  handle: DatabaseHandle;
  services: Services;
  events: RecordingChangePublisher;
  clock: TestClock;
}

/** Fresh in-memory Postgres (PGlite) with all migrations applied, plus a service container. */
export async function createTestEnv(options: { hasher?: PasswordHasher; signupPolicy?: SignupPolicy } = {}): Promise<TestEnv> {
  const handle = await createDatabase({ driver: "pglite", dataDir: "memory://" });
  const events = new RecordingChangePublisher();
  const clock = new TestClock();
  const services = createServices(handle.db, { events, now: clock.now, hasher: options.hasher ?? plainTextHasher, signupPolicy: options.signupPolicy });
  return { handle, services, events, clock };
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
