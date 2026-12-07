import { describe, expect, it } from "vitest";
import { formatRetryAfter, retryAfterMs } from "@/domain/rate-limit";
import { DEFAULT_SIGNUP_POLICY, clientKey, evaluateSignupLimit, signupWindowStart, type SignupRules } from "@/domain/signup-limits";

const now = new Date("2026-12-07T12:00:00Z");
const minutesAgo = (m: number) => new Date(now.getTime() - m * 60_000);
const times = (count: number, minutes: number) => Array.from({ length: count }, () => minutesAgo(minutes));

describe("retryAfterMs", () => {
  const rule = { limit: 2, windowMs: 60 * 60_000 };

  it("is 0 below the limit and counts only attempts inside the window", () => {
    expect(retryAfterMs([minutesAgo(5)], rule, now)).toBe(0);
    expect(retryAfterMs([minutesAgo(5), minutesAgo(61)], rule, now)).toBe(0);
  });

  it("waits until the limit-th most recent attempt leaves the window", () => {
    // Attempts 5, 20 and 50 minutes ago; the 2nd most recent (20 min) expires in 40 minutes.
    expect(retryAfterMs([minutesAgo(50), minutesAgo(5), minutesAgo(20)], rule, now)).toBe(40 * 60_000);
  });

  it("ignores timestamps in the future (clock skew between instances)", () => {
    expect(retryAfterMs([new Date(now.getTime() + 1000), minutesAgo(1)], rule, now)).toBe(0);
  });
});

describe("formatRetryAfter", () => {
  it("rounds up to whole minutes, at least one", () => {
    expect(formatRetryAfter(1)).toBe("1 min");
    expect(formatRetryAfter(60)).toBe("1 min");
    expect(formatRetryAfter(61)).toBe("2 min");
    expect(formatRetryAfter(3600)).toBe("60 min");
  });
});

describe("evaluateSignupLimit", () => {
  const rules: SignupRules = { perClient: { limit: 3, windowMs: 60 * 60_000 }, global: { limit: 5, windowMs: 60 * 60_000 } };

  it("allows attempts under both limits", () => {
    expect(evaluateSignupLimit({ byClient: times(2, 1), global: times(4, 1) }, now, rules)).toEqual({ allowed: true });
  });

  it("refuses the client that reached its limit and says when to retry", () => {
    const byClient = [minutesAgo(1), minutesAgo(2), minutesAgo(30)];
    expect(evaluateSignupLimit({ byClient, global: byClient }, now, rules)).toEqual({
      allowed: false,
      scope: "client",
      retryAfterSeconds: 30 * 60,
    });
  });

  it("refuses everyone when the global ceiling is reached", () => {
    expect(evaluateSignupLimit({ byClient: [], global: times(5, 10) }, now, rules)).toEqual({
      allowed: false,
      scope: "global",
      retryAfterSeconds: 50 * 60,
    });
  });

  it("allows again once old attempts leave the window", () => {
    expect(evaluateSignupLimit({ byClient: times(3, 61), global: times(5, 61) }, now, rules)).toEqual({ allowed: true });
  });

  it("uses the requested defaults: 10 per client per hour for both kinds", () => {
    for (const kind of ["register", "demo"] as const) {
      expect(DEFAULT_SIGNUP_POLICY[kind].perClient).toEqual({ limit: 10, windowMs: 60 * 60_000 });
      expect(DEFAULT_SIGNUP_POLICY[kind].global.limit).toBeGreaterThan(DEFAULT_SIGNUP_POLICY[kind].perClient.limit);
      const rules = DEFAULT_SIGNUP_POLICY[kind];
      expect(evaluateSignupLimit({ byClient: times(9, 1), global: times(9, 1) }, now, rules).allowed).toBe(true);
      expect(evaluateSignupLimit({ byClient: times(10, 1), global: times(10, 1) }, now, rules).allowed).toBe(false);
    }
  });

  it("looks back over the longest window", () => {
    expect(signupWindowStart(now, { perClient: { limit: 1, windowMs: 1000 }, global: { limit: 1, windowMs: 5000 } })).toEqual(
      new Date(now.getTime() - 5000),
    );
  });
});

describe("clientKey", () => {
  it("keeps IPv4 addresses, without a port or the IPv4-mapped IPv6 prefix", () => {
    expect(clientKey("203.0.113.7")).toBe("203.0.113.7");
    expect(clientKey(" 203.0.113.7:51234 ")).toBe("203.0.113.7");
    expect(clientKey("::ffff:127.0.0.1")).toBe("127.0.0.1");
  });

  it("groups IPv6 addresses by their /64 network", () => {
    const a = clientKey("2001:db8:85a3:12:aaaa:bbbb:cccc:1");
    const b = clientKey("2001:0db8:85a3:0012:ffff::2");
    expect(a).toBe("2001:db8:85a3:12::/64");
    expect(b).toBe(a);
    expect(clientKey("2001:db8:85a3:13::1")).not.toBe(a);
    expect(clientKey("[2001:db8::1]:443")).toBe("2001:db8:0:0::/64");
    expect(clientKey("fe80::1%eth0")).toBe("fe80:0:0:0::/64");
    expect(clientKey("::1")).toBe("0:0:0:0::/64");
    expect(clientKey("2001:DB8::1")).toBe("2001:db8:0:0::/64");
  });

  it("keeps anything else as a single client key", () => {
    expect(clientKey("unknown")).toBe("unknown");
    expect(clientKey("")).toBe("unknown");
    expect(clientKey("1:2:3")).toBe("1:2:3");
  });
});
