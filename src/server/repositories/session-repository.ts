import { and, eq, gt, lt } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import { sessions, users, type UserRow } from "@/server/db/schema";

export class SessionRepository {
  constructor(private readonly db: Database) {}

  async create(data: { id: string; userId: string; expiresAt: Date }): Promise<void> {
    await this.db.insert(sessions).values(data);
  }

  /** Returns the user owning a non-expired session with the given (hashed) id. */
  async findUserBySession(id: string, now: Date): Promise<UserRow | null> {
    const [row] = await this.db
      .select({ user: users })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(and(eq(sessions.id, id), gt(sessions.expiresAt, now)))
      .limit(1);
    return row?.user ?? null;
  }

  async delete(id: string): Promise<void> {
    await this.db.delete(sessions).where(eq(sessions.id, id));
  }

  async deleteExpired(now: Date): Promise<number> {
    const deleted = await this.db.delete(sessions).where(lt(sessions.expiresAt, now)).returning({ id: sessions.id });
    return deleted.length;
  }
}
