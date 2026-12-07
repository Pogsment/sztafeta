import { formatRetryAfter } from "@/domain/rate-limit";
import { DEFAULT_THROTTLE_POLICY, evaluateLoginThrottle, throttleWindowStart, type ThrottlePolicy } from "@/domain/login-throttle";
import { loginSchema, registerSchema, type LoginInput, type RegisterInput } from "@/shared/schemas";
import type { UserRow } from "@/server/db/schema";
import { ConflictError, TooManyRequestsError, UnauthorizedError } from "@/server/errors";
import { DUMMY_PASSWORD_HASH, type PasswordHasher } from "@/server/auth/password";
import { generateSessionToken, hashToken } from "@/server/auth/tokens";
import type { SignupLimiter } from "./signup-limiter";
import type { ServiceDeps } from "./types";

export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const GUEST_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface AuthResult {
  user: UserRow;
  /** Raw session token for the cookie. */
  token: string;
  expiresAt: Date;
}

/** Registration, login with brute-force throttling, server-side sessions. */
export class AuthService {
  constructor(
    private readonly deps: ServiceDeps,
    private readonly hasher: PasswordHasher,
    private readonly signups: SignupLimiter,
    private readonly throttlePolicy: ThrottlePolicy = DEFAULT_THROTTLE_POLICY,
  ) {}

  /**
   * Creates an account and logs it in. Rate limited per client IP (`ip`); every valid
   * attempt counts, including ones for an e-mail that is already taken.
   */
  async register(rawInput: RegisterInput, ip: string): Promise<AuthResult> {
    const input = registerSchema.parse(rawInput);
    await this.signups.consume("register", ip);
    const { repos } = this.deps.uow;
    if (await repos.users.findByEmail(input.email)) {
      throw new ConflictError("Konto z tym adresem e-mail już istnieje. Zaloguj się albo użyj innego adresu.");
    }
    const passwordHash = await this.hasher.hash(input.password);
    const user = await repos.users.create({ email: input.email, name: input.name, passwordHash });
    return this.startSession(user);
  }

  async login(rawInput: LoginInput, ip: string): Promise<AuthResult> {
    const input = loginSchema.parse(rawInput);
    const { repos } = this.deps.uow;
    const now = this.deps.now();

    const failures = await repos.loginAttempts.failuresSince(input.email, ip, throttleWindowStart(now, this.throttlePolicy));
    const decision = evaluateLoginThrottle(failures, now, this.throttlePolicy);
    if (!decision.allowed) {
      throw new TooManyRequestsError(
        `Zbyt wiele nieudanych prób logowania. Spróbuj ponownie za ${formatRetryAfter(decision.retryAfterSeconds)}.`,
        decision.retryAfterSeconds,
      );
    }

    const user = await repos.users.findByEmail(input.email);
    // Always run bcrypt, even for unknown e-mails, so response time does not reveal accounts.
    const passwordOk = await this.hasher.verify(input.password, user?.passwordHash ?? DUMMY_PASSWORD_HASH);
    const succeeded = Boolean(user) && passwordOk && !user!.isGuest;

    await repos.loginAttempts.record({ email: input.email, ip, succeeded, createdAt: now });
    if (!succeeded || !user) throw new UnauthorizedError("Nieprawidłowy e-mail lub hasło.");

    await repos.loginAttempts.clearFailures(input.email);
    return this.startSession(user);
  }

  async startSession(user: UserRow): Promise<AuthResult> {
    const token = generateSessionToken();
    const expiresAt = new Date(this.deps.now().getTime() + (user.isGuest ? GUEST_SESSION_TTL_MS : SESSION_TTL_MS));
    await this.deps.uow.repos.sessions.create({ id: hashToken(token), userId: user.id, expiresAt });
    return { user, token, expiresAt };
  }

  /** Resolves a session token from the cookie to its user, or null if missing/expired. */
  async authenticate(token: string | undefined | null): Promise<UserRow | null> {
    if (!token) return null;
    return this.deps.uow.repos.sessions.findUserBySession(hashToken(token), this.deps.now());
  }

  async logout(token: string | undefined | null): Promise<void> {
    if (!token) return;
    await this.deps.uow.repos.sessions.delete(hashToken(token));
  }
}
