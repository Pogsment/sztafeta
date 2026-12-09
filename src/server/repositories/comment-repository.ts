import { and, asc, eq } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import { comments, users, type CommentRow } from "@/server/db/schema";

export interface CommentWithAuthor extends CommentRow {
  authorName: string | null;
}

export class CommentRepository {
  constructor(private readonly db: Database) {}

  async listForTask(taskId: string): Promise<CommentWithAuthor[]> {
    const rows = await this.db
      .select({ comment: comments, authorName: users.name })
      .from(comments)
      .leftJoin(users, eq(users.id, comments.authorId))
      .where(eq(comments.taskId, taskId))
      .orderBy(asc(comments.createdAt));
    return rows.map((r) => ({ ...r.comment, authorName: r.authorName }));
  }

  async create(data: { taskId: string; authorId: string; body: string; createdAt?: Date }): Promise<CommentRow> {
    const [row] = await this.db.insert(comments).values(data).returning();
    return row!;
  }

  /** Inserts several comments in one statement (one round trip). */
  async createMany(data: Array<{ taskId: string; authorId: string; body: string; createdAt?: Date }>): Promise<void> {
    if (data.length > 0) await this.db.insert(comments).values(data);
  }

  async findById(taskId: string, commentId: string): Promise<CommentRow | null> {
    const [row] = await this.db
      .select()
      .from(comments)
      .where(and(eq(comments.taskId, taskId), eq(comments.id, commentId)))
      .limit(1);
    return row ?? null;
  }

  async delete(commentId: string): Promise<void> {
    await this.db.delete(comments).where(eq(comments.id, commentId));
  }
}
