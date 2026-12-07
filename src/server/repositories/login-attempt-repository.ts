import { and, eq, gt, lt } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import { loginAttempts } from "@/server/db/schema";

export class LoginAttemptRepository {
  constructor(private readonly db: Database) {}

  async record(data: { email: string; ip: string; succeeded: boolean; createdAt?: Date }): Promise<void> {
    await this.db.insert(loginAttempts).values(data);
  }

  /** Timestamps of failed attempts since `since`, for the e-mail and for the IP separately. */
  async failuresSince(email: string, ip: string, since: Date): Promise<{ byEmail: Date[]; byIp: Date[] }> {
    const failed = eq(loginAttempts.succeeded, false);
    const recent = gt(loginAttempts.createdAt, since);
    const [byEmail, byIp] = await Promise.all([
      this.db
        .select({ at: loginAttempts.createdAt })
        .from(loginAttempts)
        .where(and(eq(loginAttempts.email, email), failed, recent)),
      this.db
        .select({ at: loginAttempts.createdAt })
        .from(loginAttempts)
        .where(and(eq(loginAttempts.ip, ip), failed, recent)),
    ]);
    return { byEmail: byEmail.map((r) => r.at), byIp: byIp.map((r) => r.at) };
  }

  /** A successful login clears earlier failures for that e-mail. */
  async clearFailures(email: string): Promise<void> {
    await this.db.delete(loginAttempts).where(and(eq(loginAttempts.email, email), eq(loginAttempts.succeeded, false)));
  }

  async deleteOlderThan(cutoff: Date): Promise<number> {
    const deleted = await this.db.delete(loginAttempts).where(lt(loginAttempts.createdAt, cutoff)).returning({ id: loginAttempts.id });
    return deleted.length;
  }
}
