import { and, asc, desc, eq, inArray } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import { pokerRounds, pokerVotes, users, type PokerRoundRow } from "@/server/db/schema";
import type { PokerRoundStatus } from "@/domain/model";

export interface VoteWithUser {
  userId: string;
  name: string;
  value: string;
}

export class PokerRepository {
  constructor(private readonly db: Database) {}

  /** The open (voting or revealed) round of a task, if any. */
  async findOpenRound(taskId: string): Promise<PokerRoundRow | null> {
    const [row] = await this.db
      .select()
      .from(pokerRounds)
      .where(and(eq(pokerRounds.taskId, taskId), inArray(pokerRounds.status, ["voting", "revealed"])))
      .orderBy(desc(pokerRounds.createdAt))
      .limit(1);
    return row ?? null;
  }

  async findRound(taskId: string, roundId: string): Promise<PokerRoundRow | null> {
    const [row] = await this.db
      .select()
      .from(pokerRounds)
      .where(and(eq(pokerRounds.taskId, taskId), eq(pokerRounds.id, roundId)))
      .limit(1);
    return row ?? null;
  }

  async createRound(data: { projectId: string; taskId: string; startedById: string; createdAt?: Date }): Promise<PokerRoundRow> {
    const [row] = await this.db.insert(pokerRounds).values(data).returning();
    return row!;
  }

  async updateRound(
    roundId: string,
    changes: { status: PokerRoundStatus; finalEstimate?: number | null; revealedAt?: Date; closedAt?: Date },
  ): Promise<PokerRoundRow> {
    const [row] = await this.db.update(pokerRounds).set(changes).where(eq(pokerRounds.id, roundId)).returning();
    return row!;
  }

  async listVotes(roundId: string): Promise<VoteWithUser[]> {
    return this.db
      .select({ userId: pokerVotes.userId, name: users.name, value: pokerVotes.value })
      .from(pokerVotes)
      .innerJoin(users, eq(users.id, pokerVotes.userId))
      .where(eq(pokerVotes.roundId, roundId))
      .orderBy(asc(pokerVotes.votedAt));
  }

  /** Casts or changes a vote (one vote per user per round). */
  async upsertVote(roundId: string, userId: string, value: string): Promise<void> {
    await this.db
      .insert(pokerVotes)
      .values({ roundId, userId, value })
      .onConflictDoUpdate({ target: [pokerVotes.roundId, pokerVotes.userId], set: { value, votedAt: new Date() } });
  }

  /** Inserts the first votes of a new round in one statement (one round trip). */
  async addVotes(roundId: string, votes: Array<{ userId: string; value: string }>): Promise<void> {
    if (votes.length > 0) await this.db.insert(pokerVotes).values(votes.map((v) => ({ roundId, ...v })));
  }
}
