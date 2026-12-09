import { and, asc, eq, ne, sql } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import { comments, pokerRounds, tasks, type TaskRow } from "@/server/db/schema";
import type { TaskStatus } from "@/domain/model";

export interface TaskListRow extends TaskRow {
  commentCount: number;
  hasOpenPokerRound: boolean;
}

export type NewTask = typeof tasks.$inferInsert;
export type TaskChanges = Partial<
  Pick<
    TaskRow,
    | "title"
    | "description"
    | "status"
    | "position"
    | "priority"
    | "estimate"
    | "labels"
    | "assigneeId"
    | "sprintId"
    | "completedAt"
  >
>;

export class TaskRepository {
  constructor(private readonly db: Database) {}

  private readonly listColumns = {
    commentCount: sql<number>`(select count(*)::int from ${comments} c where c.task_id = "tasks"."id")`,
    hasOpenPokerRound: sql<boolean>`exists(select 1 from ${pokerRounds} r where r.task_id = "tasks"."id" and r.status in ('voting', 'revealed'))`,
  };

  async create(data: NewTask): Promise<TaskRow> {
    const [row] = await this.db.insert(tasks).values(data).returning();
    return row!;
  }

  /** Inserts several tasks in one statement (one round trip). The caller supplies the numbers. */
  async createMany(data: NewTask[]): Promise<void> {
    if (data.length > 0) await this.db.insert(tasks).values(data);
  }

  async findById(projectId: string, taskId: string): Promise<TaskRow | null> {
    const [row] = await this.db
      .select()
      .from(tasks)
      .where(and(eq(tasks.projectId, projectId), eq(tasks.id, taskId)))
      .limit(1);
    return row ?? null;
  }

  async findWithCounts(projectId: string, taskId: string): Promise<TaskListRow | null> {
    const [row] = await this.db
      .select({ task: tasks, ...this.listColumns })
      .from(tasks)
      .where(and(eq(tasks.projectId, projectId), eq(tasks.id, taskId)))
      .limit(1);
    return row ? { ...row.task, commentCount: row.commentCount, hasOpenPokerRound: row.hasOpenPokerRound } : null;
  }

  async listForProject(projectId: string): Promise<TaskListRow[]> {
    const rows = await this.db
      .select({ task: tasks, ...this.listColumns })
      .from(tasks)
      .where(eq(tasks.projectId, projectId))
      .orderBy(asc(tasks.status), asc(tasks.position), asc(tasks.number));
    return rows.map((r) => ({ ...r.task, commentCount: r.commentCount, hasOpenPokerRound: r.hasOpenPokerRound }));
  }

  async listForSprint(sprintId: string): Promise<TaskRow[]> {
    return this.db.select().from(tasks).where(eq(tasks.sprintId, sprintId)).orderBy(asc(tasks.position));
  }

  async update(taskId: string, changes: TaskChanges): Promise<TaskRow> {
    const [row] = await this.db
      .update(tasks)
      .set({ ...changes, updatedAt: new Date() })
      .where(eq(tasks.id, taskId))
      .returning();
    return row!;
  }

  async delete(taskId: string): Promise<void> {
    await this.db.delete(tasks).where(eq(tasks.id, taskId));
  }

  /** Ids and positions of a column, sorted, optionally without one task (the one being moved). */
  async columnPositions(projectId: string, status: TaskStatus, excludeTaskId?: string): Promise<Array<{ id: string; position: number }>> {
    return this.db
      .select({ id: tasks.id, position: tasks.position })
      .from(tasks)
      .where(
        and(
          eq(tasks.projectId, projectId),
          eq(tasks.status, status),
          excludeTaskId ? ne(tasks.id, excludeTaskId) : undefined,
        ),
      )
      .orderBy(asc(tasks.position), asc(tasks.number));
  }

  async setPosition(taskId: string, position: number): Promise<void> {
    await this.db.update(tasks).set({ position }).where(eq(tasks.id, taskId));
  }

  /** Moves unfinished tasks of a sprint back to the product backlog (used when a sprint closes). */
  async releaseUnfinishedFromSprint(sprintId: string): Promise<number> {
    const released = await this.db
      .update(tasks)
      .set({ sprintId: null, updatedAt: new Date() })
      .where(and(eq(tasks.sprintId, sprintId), ne(tasks.status, "done")))
      .returning({ id: tasks.id });
    return released.length;
  }
}
