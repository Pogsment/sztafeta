import { and, asc, eq } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import { sprints, type SprintRow } from "@/server/db/schema";

export type SprintChanges = Partial<Pick<SprintRow, "name" | "goal" | "startDate" | "endDate" | "status" | "startedAt" | "closedAt">>;

export class SprintRepository {
  constructor(private readonly db: Database) {}

  async create(data: typeof sprints.$inferInsert): Promise<SprintRow> {
    const [row] = await this.db.insert(sprints).values(data).returning();
    return row!;
  }

  /** Inserts several sprints in one statement (one round trip). */
  async createMany(data: Array<typeof sprints.$inferInsert>): Promise<void> {
    if (data.length > 0) await this.db.insert(sprints).values(data);
  }

  async listForProject(projectId: string): Promise<SprintRow[]> {
    return this.db.select().from(sprints).where(eq(sprints.projectId, projectId)).orderBy(asc(sprints.startDate), asc(sprints.createdAt));
  }

  async findById(projectId: string, sprintId: string): Promise<SprintRow | null> {
    const [row] = await this.db
      .select()
      .from(sprints)
      .where(and(eq(sprints.projectId, projectId), eq(sprints.id, sprintId)))
      .limit(1);
    return row ?? null;
  }

  async findActive(projectId: string): Promise<SprintRow | null> {
    const [row] = await this.db
      .select()
      .from(sprints)
      .where(and(eq(sprints.projectId, projectId), eq(sprints.status, "active")))
      .limit(1);
    return row ?? null;
  }

  async update(sprintId: string, changes: SprintChanges): Promise<SprintRow> {
    const [row] = await this.db.update(sprints).set(changes).where(eq(sprints.id, sprintId)).returning();
    return row!;
  }

  async delete(sprintId: string): Promise<void> {
    await this.db.delete(sprints).where(eq(sprints.id, sprintId));
  }
}
