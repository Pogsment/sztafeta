import { describe, expect, it } from "vitest";
import { evaluateLoginThrottle, type ThrottlePolicy } from "@/domain/login-throttle";

const policy: ThrottlePolicy = { windowMs: 15 * 60_000, maxFailuresPerEmail: 3, maxFailuresPerIp: 5 };
const now = new Date("2026-12-07T12:00:00Z");
const minutesAgo = (m: number) => new Date(now.getTime() - m * 60_000);

describe("evaluateLoginThrottle", () => {
  it("allows attempts below the limit", () => {
    expect(evaluateLoginThrottle({ byEmail: [minutesAgo(1), minutesAgo(2)], byIp: [] }, now, policy)).toEqual({ allowed: true });
  });

  it("blocks when the e-mail limit is reached and says when to retry", () => {
    const decision = evaluateLoginThrottle({ byEmail: [minutesAgo(1), minutesAgo(2), minutesAgo(10)], byIp: [] }, now, policy);
    // The oldest of the three failures (10 min ago) leaves the 15 min window in 5 minutes.
    expect(decision).toEqual({ allowed: false, retryAfterSeconds: 300 });
  });

  it("ignores failures outside the window", () => {
    expect(evaluateLoginThrottle({ byEmail: [minutesAgo(1), minutesAgo(2), minutesAgo(20)], byIp: [] }, now, policy)).toEqual({
      allowed: true,
    });
  });

  it("blocks by IP independently of the e-mail", () => {
    const byIp = [1, 2, 3, 4, 5].map(minutesAgo);
    expect(evaluateLoginThrottle({ byEmail: [], byIp }, now, policy).allowed).toBe(false);
  });
});
