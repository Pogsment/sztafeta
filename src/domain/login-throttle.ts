/**
 * Brute-force protection for the login endpoint.
 *
 * Failed attempts are counted in a sliding window, separately per e-mail address and per
 * client IP. When either limit is reached, further attempts are rejected until the oldest
 * failure in the window expires.
 */

import { retryAfterMs, toDecision, type RateLimitDecision } from "./rate-limit";

export interface ThrottlePolicy {
  windowMs: number;
  maxFailuresPerEmail: number;
  maxFailuresPerIp: number;
}

export const DEFAULT_THROTTLE_POLICY: ThrottlePolicy = {
  windowMs: 15 * 60 * 1000,
  maxFailuresPerEmail: 5,
  maxFailuresPerIp: 30,
};

export type ThrottleDecision = RateLimitDecision;

export function evaluateLoginThrottle(
  failures: { byEmail: readonly Date[]; byIp: readonly Date[] },
  now: Date,
  policy: ThrottlePolicy = DEFAULT_THROTTLE_POLICY,
): ThrottleDecision {
  const retryEmail = retryAfterMs(failures.byEmail, { limit: policy.maxFailuresPerEmail, windowMs: policy.windowMs }, now);
  const retryIp = retryAfterMs(failures.byIp, { limit: policy.maxFailuresPerIp, windowMs: policy.windowMs }, now);
  return toDecision(Math.max(retryEmail, retryIp));
}

export function throttleWindowStart(now: Date, policy: ThrottlePolicy = DEFAULT_THROTTLE_POLICY): Date {
  return new Date(now.getTime() - policy.windowMs);
}
