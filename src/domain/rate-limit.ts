/**
 * Sliding-window rate limiting, shared by login throttling and the sign-up limits.
 *
 * The rules are pure: callers pass the timestamps of earlier attempts (from the database) and
 * get back whether one more attempt is allowed now, and if not, how long to wait.
 */

export interface RateLimitRule {
  /** At most this many attempts... */
  limit: number;
  /** ...within this many milliseconds. */
  windowMs: number;
}

export type RateLimitDecision = { allowed: true } | { allowed: false; retryAfterSeconds: number };

/**
 * Milliseconds until one more attempt fits under the rule (0 = allowed now).
 * `previous` are earlier attempts; only those inside the window count.
 */
export function retryAfterMs(previous: readonly Date[], rule: RateLimitRule, now: Date): number {
  const nowMs = now.getTime();
  const windowStart = nowMs - rule.windowMs;
  const recent = previous
    .map((d) => d.getTime())
    .filter((t) => t > windowStart && t <= nowMs)
    .sort((a, b) => b - a);
  if (recent.length < rule.limit) return 0;
  // The limit-th most recent attempt has to leave the window before another one is allowed.
  const blocking = recent[rule.limit - 1]!;
  return Math.max(blocking + rule.windowMs - nowMs, 1);
}

export function toDecision(retryMs: number): RateLimitDecision {
  return retryMs > 0 ? { allowed: false, retryAfterSeconds: Math.ceil(retryMs / 1000) } : { allowed: true };
}

/** Polish "try again in …" fragment for a wait in seconds, rounded up to whole minutes. */
export function formatRetryAfter(retryAfterSeconds: number): string {
  const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
  return `${minutes} min`;
}
