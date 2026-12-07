/**
 * Abuse protection for the two unauthenticated endpoints that create accounts:
 * registration and the one-click demo (which creates 4 users, a project and 16 tasks).
 *
 * Two sliding-window rules per kind:
 *  - per client: limits one script on one address;
 *  - global: a ceiling for the whole app, so a script rotating many addresses still cannot
 *    fill the (free-tier) database. It is set far above normal use for a course project.
 *
 * A client is an IPv4 address or an IPv6 /64 network: one IPv6 subscriber usually gets a whole
 * /64 and could otherwise use a fresh address for every request.
 */

import { retryAfterMs, toDecision, type RateLimitDecision, type RateLimitRule } from "./rate-limit";

export const SIGNUP_KINDS = ["register", "demo"] as const;
export type SignupKind = (typeof SIGNUP_KINDS)[number];

export interface SignupRules {
  perClient: RateLimitRule;
  global: RateLimitRule;
}

export type SignupPolicy = Record<SignupKind, SignupRules>;

const HOUR = 60 * 60 * 1000;

export const DEFAULT_SIGNUP_POLICY: SignupPolicy = {
  register: { perClient: { limit: 10, windowMs: HOUR }, global: { limit: 200, windowMs: HOUR } },
  demo: { perClient: { limit: 10, windowMs: HOUR }, global: { limit: 200, windowMs: HOUR } },
};

/** Which rule stopped the attempt; decides the message shown to the person. */
export type SignupLimitDecision = { allowed: true } | { allowed: false; scope: "client" | "global"; retryAfterSeconds: number };

/**
 * Decides whether one more account of `kind` may be created now.
 * `previous` are earlier attempts in the window: from this client and from everyone.
 */
export function evaluateSignupLimit(
  previous: { byClient: readonly Date[]; global: readonly Date[] },
  now: Date,
  rules: SignupRules,
): SignupLimitDecision {
  const client = toDecision(retryAfterMs(previous.byClient, rules.perClient, now));
  if (!client.allowed) return { allowed: false, scope: "client", retryAfterSeconds: client.retryAfterSeconds };
  const global: RateLimitDecision = toDecision(retryAfterMs(previous.global, rules.global, now));
  if (!global.allowed) return { allowed: false, scope: "global", retryAfterSeconds: global.retryAfterSeconds };
  return { allowed: true };
}

/** Start of the longest window of the rules: older attempts never matter. */
export function signupWindowStart(now: Date, rules: SignupRules): Date {
  return new Date(now.getTime() - Math.max(rules.perClient.windowMs, rules.global.windowMs));
}

/**
 * Normalises a client address to the key the per-client limit is counted under:
 * IPv4 as is (a ":port" suffix and the IPv4-mapped IPv6 form are removed), IPv6 reduced to its
 * /64 prefix. Anything unparsable is kept (lower-cased), so it is still limited as one client.
 */
export function clientKey(rawIp: string): string {
  let ip = rawIp.trim().toLowerCase();
  if (ip.startsWith("[")) ip = ip.slice(1, ip.indexOf("]") > 0 ? ip.indexOf("]") : undefined);
  const v4 = /^(?:::ffff:)?(\d{1,3}(?:\.\d{1,3}){3})(?::\d+)?$/.exec(ip);
  if (v4) return v4[1]!;
  const zone = ip.indexOf("%");
  if (zone >= 0) ip = ip.slice(0, zone);
  const groups = expandIpv6(ip);
  if (!groups) return ip || "unknown";
  return `${groups.slice(0, 4).join(":")}::/64`;
}

/** The 8 hextets of an IPv6 address (without leading zeros), or null if it is not one. */
function expandIpv6(ip: string): string[] | null {
  if (!ip.includes(":") || !/^[0-9a-f:]+$/.test(ip)) return null;
  const parts = ip.split("::");
  if (parts.length > 2) return null;
  const head = parts[0] ? parts[0].split(":") : [];
  const tail = parts.length === 2 && parts[1] ? parts[1].split(":") : [];
  const missing = 8 - head.length - tail.length;
  if (parts.length === 1 ? missing !== 0 : missing < 1) return null;
  const groups = [...head, ...Array<string>(parts.length === 2 ? missing : 0).fill("0"), ...tail];
  if (groups.some((g) => g.length === 0 || g.length > 4)) return null;
  return groups.map((g) => g.replace(/^0+(?=.)/, ""));
}
