import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bcryptPasswordHasher } from "@/server/auth/password";
import { ConflictError, TooManyRequestsError, UnauthorizedError } from "@/server/errors";
import { createTestEnv, type TestEnv } from "../helpers/test-env";

describe("AuthService (embedded Postgres, real bcrypt)", () => {
  let env: TestEnv;

  beforeAll(async () => {
    env = await createTestEnv({ hasher: bcryptPasswordHasher });
  });
  afterAll(() => env.handle.close());

  it("registers a user, stores only a password hash and opens a session", async () => {
    const result = await env.services.auth.register({ name: "Ala Nowak", email: "ala@example.com", password: "bardzo-tajne" }, "203.0.113.1");
    expect(result.user.passwordHash).not.toContain("bardzo-tajne");
    expect(result.user.passwordHash).toMatch(/^\$2[aby]\$10\$/);
    const authenticated = await env.services.auth.authenticate(result.token);
    expect(authenticated?.id).toBe(result.user.id);
  });

  it("rejects a second account with the same e-mail", async () => {
    await expect(
      env.services.auth.register({ name: "Ala Druga", email: "ala@example.com", password: "inne-haslo" }, "203.0.113.1"),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it("logs in with the right password and rejects a wrong one", async () => {
    const ok = await env.services.auth.login({ email: "ala@example.com", password: "bardzo-tajne" }, "10.0.0.1");
    expect(ok.user.email).toBe("ala@example.com");
    await expect(env.services.auth.login({ email: "ala@example.com", password: "zle" }, "10.0.0.1")).rejects.toBeInstanceOf(
      UnauthorizedError,
    );
    await expect(env.services.auth.login({ email: "nikt@example.com", password: "zle" }, "10.0.0.1")).rejects.toBeInstanceOf(
      UnauthorizedError,
    );
  });

  it("invalidates the session on logout", async () => {
    const { token } = await env.services.auth.login({ email: "ala@example.com", password: "bardzo-tajne" }, "10.0.0.2");
    await env.services.auth.logout(token);
    expect(await env.services.auth.authenticate(token)).toBeNull();
  });

  it("treats expired sessions as logged out", async () => {
    const { token } = await env.services.auth.login({ email: "ala@example.com", password: "bardzo-tajne" }, "10.0.0.3");
    env.clock.advance(31 * 24 * 60 * 60 * 1000);
    expect(await env.services.auth.authenticate(token)).toBeNull();
    env.clock.set("2026-12-07T10:00:00Z");
  });

  it("locks the e-mail after five failed attempts, even for the right password", async () => {
    await env.services.auth.register({ name: "Bartek", email: "bartek@example.com", password: "poprawne-haslo" }, "203.0.113.1");
    for (let i = 0; i < 5; i += 1) {
      await expect(
        env.services.auth.login({ email: "bartek@example.com", password: `zle-${i}` }, `192.168.0.${i}`),
      ).rejects.toBeInstanceOf(UnauthorizedError);
    }
    await expect(
      env.services.auth.login({ email: "bartek@example.com", password: "poprawne-haslo" }, "192.168.1.1"),
    ).rejects.toBeInstanceOf(TooManyRequestsError);

    // After the window passes, the right password works again.
    env.clock.advance(16 * 60 * 1000);
    const ok = await env.services.auth.login({ email: "bartek@example.com", password: "poprawne-haslo" }, "192.168.1.1");
    expect(ok.user.email).toBe("bartek@example.com");
  });

  it("does not let guest accounts log in with a password", async () => {
    const demo = await env.services.demo.createDemoAccount("203.0.113.1");
    await expect(env.services.auth.login({ email: demo.user.email, password: "cokolwiek" }, "10.0.0.9")).rejects.toBeInstanceOf(
      UnauthorizedError,
    );
  });
});
