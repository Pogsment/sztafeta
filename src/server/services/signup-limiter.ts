import { formatRetryAfter } from "@/domain/rate-limit";
import {
  DEFAULT_SIGNUP_POLICY,
  clientKey,
  evaluateSignupLimit,
  signupWindowStart,
  type SignupKind,
  type SignupPolicy,
} from "@/domain/signup-limits";
import { TooManyRequestsError } from "@/server/errors";
import type { ServiceDeps } from "./types";

const MESSAGES: Record<SignupKind, Record<"client" | "global", (wait: string) => string>> = {
  register: {
    client: (wait) => `Z Twojej sieci założono ostatnio zbyt wiele kont. Spróbuj ponownie za ${wait}.`,
    global: (wait) => `Zakładanie kont jest chwilowo wstrzymane, bo przybyło ich bardzo dużo. Spróbuj ponownie za ${wait}.`,
  },
  demo: {
    client: (wait) =>
      `Z Twojej sieci utworzono ostatnio zbyt wiele kont demo. Spróbuj ponownie za ${wait} albo załóż zwykłe konto.`,
    global: (wait) => `Demo jest teraz bardzo oblegane. Spróbuj ponownie za ${wait} albo załóż zwykłe konto.`,
  },
};

/**
 * Enforces the sign-up limits (see src/domain/signup-limits.ts) with counters in the database,
 * so the limit holds across serverless instances.
 *
 * The attempt is recorded first and the earlier attempts are counted afterwards. Requests that
 * arrive at the same moment therefore see each other: a burst of parallel requests cannot all
 * pass the check before any of them is recorded (at worst a few extra are refused). A refused
 * attempt is removed again, so being refused does not extend the wait.
 */
export class SignupLimiter {
  constructor(
    private readonly deps: ServiceDeps,
    private readonly policy: SignupPolicy = DEFAULT_SIGNUP_POLICY,
  ) {}

  /** Records one attempt of `kind` from `ip`, or throws TooManyRequestsError (429). */
  async consume(kind: SignupKind, ip: string): Promise<void> {
    const rules = this.policy[kind];
    const repo = this.deps.uow.repos.signupAttempts;
    const now = this.deps.now();
    const key = clientKey(ip);

    const id = await repo.record({ kind, clientKey: key, createdAt: now });
    const previous = await repo.attemptsSince(kind, key, signupWindowStart(now, rules), id, {
      perClient: rules.perClient.limit,
      global: rules.global.limit,
    });
    const decision = evaluateSignupLimit(previous, now, rules);
    if (decision.allowed) return;

    await repo.delete(id);
    throw new TooManyRequestsError(MESSAGES[kind][decision.scope](formatRetryAfter(decision.retryAfterSeconds)), decision.retryAfterSeconds);
  }
}
