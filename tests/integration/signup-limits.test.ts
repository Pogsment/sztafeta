import { count, eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_SIGNUP_POLICY, type SignupPolicy } from "@/domain/signup-limits";
import { users } from "@/server/db/schema";
import { TooManyRequestsError } from "@/server/errors";
import { createTestEnv, type TestEnv } from "../helpers/test-env";

const HOUR = 60 * 60_000;
let env: TestEnv | null = null;
afterEach(async () => {
  await env?.handle.close();
  env = null;
});

let emailCounter = 0;
const register = (e: TestEnv, ip: string) => {
  emailCounter += 1;
  return e.services.auth.register({ name: "Osoba Testowa", email: `limit${emailCounter}@example.com`, password: "tajne-haslo-123" }, ip);
};

async function rejection(promise: Promise<unknown>): Promise<TooManyRequestsError> {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(TooManyRequestsError);
  return error as TooManyRequestsError;
}

describe("sign-up limits (embedded Postgres)", () => {
  it("allows 10 registrations per IP per hour, refuses the 11th with a Polish message and Retry-After", async () => {
    env = await createTestEnv();
    for (let i = 0; i < 10; i += 1) {
      await register(env, "198.51.100.1");
      env.clock.advance(60_000);
    }
    const error = await rejection(register(env, "198.51.100.1"));
    expect(error.status).toBe(429);
    expect(error.message).toBe("Z Twojej sieci założono ostatnio zbyt wiele kont. Spróbuj ponownie za 50 min.");
    // The first attempt was 10 minutes ago, so it leaves the one-hour window in 50 minutes.
    expect(error.retryAfterSeconds).toBe(50 * 60);

    // Other clients are not affected.
    await expect(register(env, "198.51.100.2")).resolves.toBeTruthy();

    // A refused attempt is not counted: once the first attempt expires, exactly one more fits.
    env.clock.advance(50 * 60_000);
    await expect(register(env, "198.51.100.1")).resolves.toBeTruthy();
    await rejection(register(env, "198.51.100.1"));
  });

  it("counts attempts for an e-mail that is already taken", async () => {
    env = await createTestEnv({ signupPolicy: { ...DEFAULT_SIGNUP_POLICY, register: { ...DEFAULT_SIGNUP_POLICY.register, perClient: { limit: 2, windowMs: HOUR } } } });
    const input = { name: "Ola", email: "zajety@example.com", password: "tajne-haslo-123" };
    await env.services.auth.register(input, "198.51.100.9");
    await expect(env.services.auth.register(input, "198.51.100.9")).rejects.toMatchObject({ status: 409 });
    await rejection(env.services.auth.register({ ...input, email: "inny@example.com" }, "198.51.100.9"));
  });

  it("does not count invalid input", async () => {
    env = await createTestEnv({ signupPolicy: { ...DEFAULT_SIGNUP_POLICY, register: { ...DEFAULT_SIGNUP_POLICY.register, perClient: { limit: 1, windowMs: HOUR } } } });
    await expect(env.services.auth.register({ name: "", email: "x", password: "1" }, "198.51.100.10")).rejects.toThrow();
    await expect(register(env, "198.51.100.10")).resolves.toBeTruthy();
  });

  it("limits demo accounts per IP; addresses in one IPv6 /64 share the limit", async () => {
    env = await createTestEnv({ signupPolicy: { ...DEFAULT_SIGNUP_POLICY, demo: { ...DEFAULT_SIGNUP_POLICY.demo, perClient: { limit: 2, windowMs: HOUR } } } });
    await env.services.demo.createDemoAccount("2001:db8:1:2::10");
    await env.services.demo.createDemoAccount("2001:db8:1:2::11");
    const error = await rejection(env.services.demo.createDemoAccount("2001:db8:1:2:ffff::1"));
    expect(error.message).toMatch(/^Z Twojej sieci utworzono ostatnio zbyt wiele kont demo\. Spróbuj ponownie za 60 min albo załóż zwykłe konto\.$/);
    // Nothing was created for the refused request: still 2 guests (+ 3 teammates each).
    const [guests] = await env.handle.db.select({ count: count() }).from(users).where(eq(users.isGuest, true));
    expect(guests?.count).toBe(8);
    // A different /64 is a different client.
    await expect(env.services.demo.createDemoAccount("2001:db8:1:3::10")).resolves.toBeTruthy();
    // Registration has its own counter.
    await expect(register(env, "2001:db8:1:2::12")).resolves.toBeTruthy();
  });

  it("applies the default demo limit of 10 per IP per hour", async () => {
    env = await createTestEnv();
    for (let i = 0; i < 10; i += 1) await env.services.demo.createDemoAccount("192.0.2.50");
    await rejection(env.services.demo.createDemoAccount("192.0.2.50"));
  });

  it("stops everyone when the global ceiling is reached", async () => {
    const policy: SignupPolicy = { ...DEFAULT_SIGNUP_POLICY, register: { perClient: { limit: 10, windowMs: HOUR }, global: { limit: 3, windowMs: HOUR } } };
    env = await createTestEnv({ signupPolicy: policy });
    await register(env, "192.0.2.1");
    await register(env, "192.0.2.2");
    await register(env, "192.0.2.3");
    const error = await rejection(register(env, "192.0.2.4"));
    expect(error.message).toMatch(/^Zakładanie kont jest chwilowo wstrzymane/);
  });

  it("refuses a burst of parallel requests beyond the limit", async () => {
    env = await createTestEnv({ signupPolicy: { ...DEFAULT_SIGNUP_POLICY, register: { ...DEFAULT_SIGNUP_POLICY.register, perClient: { limit: 3, windowMs: HOUR } } } });
    const results = await Promise.allSettled(Array.from({ length: 8 }, () => register(env!, "192.0.2.77")));
    const created = results.filter((r) => r.status === "fulfilled").length;
    expect(created).toBeLessThanOrEqual(3);
    expect(results.filter((r) => r.status === "rejected").every((r) => (r as PromiseRejectedResult).reason instanceof TooManyRequestsError)).toBe(true);
  });

  it("the daily maintenance job deletes attempts older than a day", async () => {
    env = await createTestEnv();
    await register(env, "192.0.2.90");
    await env.services.demo.createDemoAccount("192.0.2.90");
    env.clock.advance(25 * HOUR);
    await register(env, "192.0.2.91");
    const report = await env.services.maintenance.runDaily();
    expect(report.deletedSignupAttempts).toBe(2);
    const again = await env.services.maintenance.runDaily();
    expect(again.deletedSignupAttempts).toBe(0);
  });
});
