import { and, eq, lt } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import { users, type UserRow } from "@/server/db/schema";

export class UserRepository {
  constructor(private readonly db: Database) {}

  async findById(id: string): Promise<UserRow | null> {
    const [row] = await this.db.select().from(users).where(eq(users.id, id)).limit(1);
    return row ?? null;
  }

  async findByEmail(email: string): Promise<UserRow | null> {
    const [row] = await this.db.select().from(users).where(eq(users.email, email)).limit(1);
    return row ?? null;
  }

  async create(data: { email: string; name: string; passwordHash: string; isGuest?: boolean; createdAt?: Date }): Promise<UserRow> {
    const [row] = await this.db.insert(users).values(data).returning();
    return row!;
  }

  /** Inserts several users in one statement (one round trip). */
  async createMany(data: Array<typeof users.$inferInsert>): Promise<UserRow[]> {
    if (data.length === 0) return [];
    return this.db.insert(users).values(data).returning();
  }

  /** Deletes guest (demo) accounts created before `cutoff`; returns how many were removed. */
  async deleteGuestsCreatedBefore(cutoff: Date): Promise<number> {
    const deleted = await this.db
      .delete(users)
      .where(and(eq(users.isGuest, true), lt(users.createdAt, cutoff)))
      .returning({ id: users.id });
    return deleted.length;
  }
}
