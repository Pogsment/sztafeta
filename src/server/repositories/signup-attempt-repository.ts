import { and, desc, eq, gt, lt, ne } from "drizzle-orm";
import type { SignupKind } from "@/domain/signup-limits";
import type { Database } from "@/server/db/client";
import { signupAttempts } from "@/server/db/schema";

export class SignupAttemptRepository {
  constructor(private readonly db: Database) {}

  async record(data: { kind: SignupKind; clientKey: string; createdAt: Date }): Promise<string> {
    const [row] = await this.db.insert(signupAttempts).values(data).returning({ id: signupAttempts.id });
    return row!.id;
  }

  /**
   * Timestamps of other attempts of `kind` since `since`: from the client and from everyone.
   * Only the most recent `limits` rows are needed to evaluate a rule, so no more are read.
   */
  async attemptsSince(
    kind: SignupKind,
    clientKey: string,
    since: Date,
    excludeId: string,
    limits: { perClient: number; global: number },
  ): Promise<{ byClient: Date[]; global: Date[] }> {
    const base = and(eq(signupAttempts.kind, kind), gt(signupAttempts.createdAt, since), ne(signupAttempts.id, excludeId));
    const [byClient, global] = await Promise.all([
      this.db
        .select({ at: signupAttempts.createdAt })
        .from(signupAttempts)
        .where(and(base, eq(signupAttempts.clientKey, clientKey)))
        .orderBy(desc(signupAttempts.createdAt))
        .limit(limits.perClient),
      this.db
        .select({ at: signupAttempts.createdAt })
        .from(signupAttempts)
        .where(base)
        .orderBy(desc(signupAttempts.createdAt))
        .limit(limits.global),
    ]);
    return { byClient: byClient.map((r) => r.at), global: global.map((r) => r.at) };
  }

  async delete(id: string): Promise<void> {
    await this.db.delete(signupAttempts).where(eq(signupAttempts.id, id));
  }

  async deleteOlderThan(cutoff: Date): Promise<number> {
    const deleted = await this.db.delete(signupAttempts).where(lt(signupAttempts.createdAt, cutoff)).returning({ id: signupAttempts.id });
    return deleted.length;
  }
}
