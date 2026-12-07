import type { TaskStatus } from "@/domain/model";
import { evenlySpacedPositions, positionAfterLast, positionForIndex } from "@/domain/ordering";
import type { TaskDto } from "@/shared/dto";
import {
  createTaskSchema,
  moveTaskSchema,
  updateTaskSchema,
  type CreateTaskInput,
  type MoveTaskInput,
  type UpdateTaskInput,
} from "@/shared/schemas";
import { NotFoundError, ValidationError } from "@/server/errors";
import type { Repositories } from "@/server/repositories";
import type { TaskChanges } from "@/server/repositories/task-repository";
import type { TaskRow } from "@/server/db/schema";
import { toTaskDto } from "./mappers";
import { requireProjectAccess, type ProjectAccess } from "./project-access";
import type { ServiceDeps } from "./types";

export const TASK_NOT_FOUND = "Nie znaleziono zadania. Mogło zostać usunięte.";

/** Tasks on the board: CRUD, ordering within and between columns, sprint assignment. */
export class TaskService {
  constructor(private readonly deps: ServiceDeps) {}

  async list(projectId: string, userId: string): Promise<TaskDto[]> {
    const { repos } = this.deps.uow;
    const access = await requireProjectAccess(repos, projectId, userId, "project.view");
    const rows = await repos.tasks.listForProject(projectId);
    return rows.map((row) => toTaskDto(row, access.project.key));
  }

  async get(projectId: string, userId: string, taskId: string): Promise<TaskDto> {
    const { repos } = this.deps.uow;
    const access = await requireProjectAccess(repos, projectId, userId, "project.view");
    return this.loadDto(repos, access, taskId);
  }

  async create(projectId: string, userId: string, input: CreateTaskInput): Promise<TaskDto> {
    const data = createTaskSchema.parse(input);
    const access = await requireProjectAccess(this.deps.uow.repos, projectId, userId, "task.create");
    await this.validateReferences(this.deps.uow.repos, projectId, data);

    const task = await this.deps.uow.transaction(async (repos) => {
      const number = await repos.projects.nextTaskNumber(projectId);
      const column = await repos.tasks.columnPositions(projectId, data.status);
      return repos.tasks.create({
        ...data,
        projectId,
        number,
        position: positionAfterLast(column.map((c) => c.position)),
        createdById: userId,
        completedAt: data.status === "done" ? this.deps.now() : null,
      });
    });
    await this.deps.events.publish({ projectId, topic: "board", entityId: task.id });
    return this.loadDto(this.deps.uow.repos, access, task.id);
  }

  async update(projectId: string, userId: string, taskId: string, rawInput: UpdateTaskInput): Promise<TaskDto> {
    const input = updateTaskSchema.parse(rawInput);
    const { repos } = this.deps.uow;
    const access = await requireProjectAccess(repos, projectId, userId, "task.update");
    const task = await this.requireTask(repos, projectId, taskId);
    await this.validateReferences(repos, projectId, input);

    const changes: TaskChanges = { ...input };
    if (input.status && input.status !== task.status) {
      // Changing the column through the edit form puts the task at the end of the new column.
      const column = await repos.tasks.columnPositions(projectId, input.status, task.id);
      changes.position = positionAfterLast(column.map((c) => c.position));
      changes.completedAt = this.completedAtFor(task, input.status);
    }
    await repos.tasks.update(task.id, changes);
    await this.deps.events.publish({ projectId, topic: "board", entityId: task.id });
    return this.loadDto(repos, access, task.id);
  }

  /**
   * Drag and drop: puts the task into `status` at `index` (0-based, counted among the other
   * tasks of that column). Only the moved task is rewritten unless the column needs rebalancing.
   */
  async move(projectId: string, userId: string, taskId: string, rawInput: MoveTaskInput): Promise<TaskDto> {
    const input = moveTaskSchema.parse(rawInput);
    const access = await requireProjectAccess(this.deps.uow.repos, projectId, userId, "task.update");
    await this.deps.uow.transaction(async (repos) => {
      const task = await this.requireTask(repos, projectId, taskId);
      const column = await repos.tasks.columnPositions(projectId, input.status, task.id);
      const result = positionForIndex(
        column.map((c) => c.position),
        input.index,
      );

      let position: number;
      if (result.kind === "position") {
        position = result.position;
      } else {
        // Renumber the whole column with the moved task inserted at the requested index.
        const ids = column.map((c) => c.id);
        ids.splice(Math.min(input.index, ids.length), 0, task.id);
        const positions = evenlySpacedPositions(ids.length);
        for (const [i, id] of ids.entries()) {
          if (id !== task.id) await repos.tasks.setPosition(id, positions[i]!);
        }
        position = positions[ids.indexOf(task.id)]!;
      }

      await repos.tasks.update(task.id, {
        status: input.status,
        position,
        completedAt: this.completedAtFor(task, input.status),
      });
    });
    await this.deps.events.publish({ projectId, topic: "board", entityId: taskId });
    return this.loadDto(this.deps.uow.repos, access, taskId);
  }

  async delete(projectId: string, userId: string, taskId: string): Promise<void> {
    const { repos } = this.deps.uow;
    await requireProjectAccess(repos, projectId, userId, "task.delete");
    const task = await this.requireTask(repos, projectId, taskId);
    await repos.tasks.delete(task.id);
    await this.deps.events.publish({ projectId, topic: "board", entityId: task.id });
  }

  private completedAtFor(task: TaskRow, nextStatus: TaskStatus): Date | null {
    if (nextStatus !== "done") return null;
    return task.status === "done" && task.completedAt ? task.completedAt : this.deps.now();
  }

  private async requireTask(repos: Repositories, projectId: string, taskId: string): Promise<TaskRow> {
    const task = await repos.tasks.findById(projectId, taskId);
    if (!task) throw new NotFoundError(TASK_NOT_FOUND);
    return task;
  }

  private async loadDto(repos: Repositories, access: ProjectAccess, taskId: string): Promise<TaskDto> {
    const row = await repos.tasks.findWithCounts(access.project.id, taskId);
    if (!row) throw new NotFoundError(TASK_NOT_FOUND);
    return toTaskDto(row, access.project.key);
  }

  /** The assignee must be a project member and the sprint must belong to the project and be open. */
  private async validateReferences(
    repos: Repositories,
    projectId: string,
    data: { assigneeId?: string | null; sprintId?: string | null },
  ): Promise<void> {
    const fieldErrors: Record<string, string[]> = {};
    if (data.assigneeId) {
      const membership = await repos.projects.findMembership(projectId, data.assigneeId);
      if (!membership) fieldErrors.assigneeId = ["Ta osoba nie należy do projektu."];
    }
    if (data.sprintId) {
      const sprint = await repos.sprints.findById(projectId, data.sprintId);
      if (!sprint) fieldErrors.sprintId = ["Nie znaleziono sprintu w tym projekcie."];
      else if (sprint.status === "closed") fieldErrors.sprintId = ["Nie można dodawać zadań do zamkniętego sprintu."];
    }
    if (Object.keys(fieldErrors).length > 0) throw new ValidationError("Popraw zaznaczone pola.", fieldErrors);
  }
}
