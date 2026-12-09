import { and, asc, eq, ne, notExists, sql } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import { projectMembers, projects, sprints, tasks, users, type ProjectRow } from "@/server/db/schema";
import type { ProjectRole } from "@/domain/model";

export interface ProjectListRow {
  id: string;
  name: string;
  key: string;
  description: string;
  role: ProjectRole;
  memberCount: number;
  openTaskCount: number;
  activeSprintName: string | null;
}

export interface MemberRow {
  userId: string;
  name: string;
  email: string;
  role: ProjectRole;
  joinedAt: Date;
}

export class ProjectRepository {
  constructor(private readonly db: Database) {}

  /** `taskCounter` lets a caller that inserts numbered tasks itself (the demo seed) reserve the numbers up front. */
  async create(data: { name: string; key: string; description: string; inviteCode: string; taskCounter?: number }): Promise<ProjectRow> {
    const [row] = await this.db.insert(projects).values(data).returning();
    return row!;
  }

  async findById(id: string): Promise<ProjectRow | null> {
    const [row] = await this.db.select().from(projects).where(eq(projects.id, id)).limit(1);
    return row ?? null;
  }

  async findByInviteCode(code: string): Promise<ProjectRow | null> {
    const [row] = await this.db.select().from(projects).where(eq(projects.inviteCode, code)).limit(1);
    return row ?? null;
  }

  async update(id: string, data: Partial<Pick<ProjectRow, "name" | "description" | "inviteCode">>): Promise<ProjectRow> {
    const [row] = await this.db.update(projects).set(data).where(eq(projects.id, id)).returning();
    return row!;
  }

  async delete(id: string): Promise<void> {
    await this.db.delete(projects).where(eq(projects.id, id));
  }

  /** Atomically reserves the next task number of a project. */
  async nextTaskNumber(projectId: string): Promise<number> {
    const [row] = await this.db
      .update(projects)
      .set({ taskCounter: sql`${projects.taskCounter} + 1` })
      .where(eq(projects.id, projectId))
      .returning({ value: projects.taskCounter });
    return row!.value;
  }

  /** Bumps the change counter used by realtime clients; returns the new value. */
  async bumpVersion(projectId: string): Promise<number> {
    const [row] = await this.db
      .update(projects)
      .set({ version: sql`${projects.version} + 1` })
      .where(eq(projects.id, projectId))
      .returning({ value: projects.version });
    return row?.value ?? 0;
  }

  async getVersion(projectId: string): Promise<number | null> {
    const [row] = await this.db.select({ value: projects.version }).from(projects).where(eq(projects.id, projectId)).limit(1);
    return row?.value ?? null;
  }

  async listForUser(userId: string): Promise<ProjectListRow[]> {
    const memberCount = sql<number>`(select count(*)::int from ${projectMembers} pm where pm.project_id = "projects"."id")`;
    const openTaskCount = sql<number>`(select count(*)::int from ${tasks} t where t.project_id = "projects"."id" and t.status <> 'done')`;
    const activeSprintName = sql<string | null>`(select s.name from ${sprints} s where s.project_id = "projects"."id" and s.status = 'active' limit 1)`;
    return this.db
      .select({
        id: projects.id,
        name: projects.name,
        key: projects.key,
        description: projects.description,
        role: projectMembers.role,
        memberCount,
        openTaskCount,
        activeSprintName,
      })
      .from(projectMembers)
      .innerJoin(projects, eq(projects.id, projectMembers.projectId))
      .where(eq(projectMembers.userId, userId))
      .orderBy(asc(projects.name));
  }

  async findMembership(projectId: string, userId: string): Promise<{ role: ProjectRole } | null> {
    const [row] = await this.db
      .select({ role: projectMembers.role })
      .from(projectMembers)
      .where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, userId)))
      .limit(1);
    return row ?? null;
  }

  async listMembers(projectId: string): Promise<MemberRow[]> {
    return this.db
      .select({
        userId: users.id,
        name: users.name,
        email: users.email,
        role: projectMembers.role,
        joinedAt: projectMembers.joinedAt,
      })
      .from(projectMembers)
      .innerJoin(users, eq(users.id, projectMembers.userId))
      .where(eq(projectMembers.projectId, projectId))
      .orderBy(asc(projectMembers.joinedAt), asc(users.name));
  }

  async addMember(projectId: string, userId: string, role: ProjectRole, joinedAt?: Date): Promise<void> {
    await this.db.insert(projectMembers).values({ projectId, userId, role, joinedAt }).onConflictDoNothing();
  }

  /** Adds several members in one statement (one round trip). */
  async addMembers(projectId: string, members: Array<{ userId: string; role: ProjectRole; joinedAt?: Date }>): Promise<void> {
    if (members.length === 0) return;
    await this.db
      .insert(projectMembers)
      .values(members.map((m) => ({ projectId, ...m })))
      .onConflictDoNothing();
  }

  async removeMember(projectId: string, userId: string): Promise<void> {
    await this.db.delete(projectMembers).where(and(eq(projectMembers.projectId, projectId), eq(projectMembers.userId, userId)));
  }

  /** Unassigns a (former) member from the project's tasks. */
  async unassignMember(projectId: string, userId: string): Promise<void> {
    await this.db
      .update(tasks)
      .set({ assigneeId: null })
      .where(and(eq(tasks.projectId, projectId), eq(tasks.assigneeId, userId)));
  }

  /** Deletes projects that no longer have any member (e.g. after demo accounts were removed). */
  async deleteOrphaned(): Promise<number> {
    const deleted = await this.db
      .delete(projects)
      .where(notExists(this.db.select({ one: sql`1` }).from(projectMembers).where(sql`${projectMembers.projectId} = "projects"."id"`)))
      .returning({ id: projects.id });
    return deleted.length;
  }

  async isKeyUsedByUser(userId: string, key: string, exceptProjectId?: string): Promise<boolean> {
    const rows = await this.db
      .select({ id: projects.id })
      .from(projectMembers)
      .innerJoin(projects, eq(projects.id, projectMembers.projectId))
      .where(
        and(
          eq(projectMembers.userId, userId),
          eq(projects.key, key),
          exceptProjectId ? ne(projects.id, exceptProjectId) : undefined,
        ),
      )
      .limit(1);
    return rows.length > 0;
  }
}
