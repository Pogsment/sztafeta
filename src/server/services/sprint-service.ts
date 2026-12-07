import { computeBurndown } from "@/domain/burndown";
import { daysBetween, toDayKey } from "@/domain/dates";
import type { BurndownDto, SprintDto } from "@/shared/dto";
import {
  MAX_SPRINT_DAYS,
  createSprintSchema,
  updateSprintSchema,
  type CreateSprintInput,
  type UpdateSprintInput,
} from "@/shared/schemas";
import type { SprintRow } from "@/server/db/schema";
import { ConflictError, NotFoundError, ValidationError } from "@/server/errors";
import { toSprintDto } from "./mappers";
import { requireProjectAccess } from "./project-access";
import type { ServiceDeps } from "./types";

/** Sprint lifecycle (planned -> active -> closed) and the burndown chart. */
export class SprintService {
  constructor(private readonly deps: ServiceDeps) {}

  async list(projectId: string, userId: string): Promise<SprintDto[]> {
    await requireProjectAccess(this.deps.uow.repos, projectId, userId, "project.view");
    return (await this.deps.uow.repos.sprints.listForProject(projectId)).map(toSprintDto);
  }

  async create(projectId: string, userId: string, input: CreateSprintInput): Promise<SprintDto> {
    const data = createSprintSchema.parse(input);
    await requireProjectAccess(this.deps.uow.repos, projectId, userId, "sprint.manage");
    const sprint = await this.deps.uow.repos.sprints.create({ ...data, projectId });
    await this.deps.events.publish({ projectId, topic: "sprints", entityId: sprint.id });
    return toSprintDto(sprint);
  }

  async update(projectId: string, userId: string, sprintId: string, rawInput: UpdateSprintInput): Promise<SprintDto> {
    const input = updateSprintSchema.parse(rawInput);
    await requireProjectAccess(this.deps.uow.repos, projectId, userId, "sprint.manage");
    const sprint = await this.requireSprint(projectId, sprintId);
    if (sprint.status === "closed") throw new ConflictError("Zamkniętego sprintu nie można już edytować.");
    const startDate = input.startDate ?? sprint.startDate;
    const endDate = input.endDate ?? sprint.endDate;
    const length = daysBetween(startDate, endDate);
    if (length < 0 || length > MAX_SPRINT_DAYS) {
      throw new ValidationError("Popraw zaznaczone pola.", {
        endDate: [`Data końca musi być taka sama lub późniejsza niż data początku, a sprint może trwać najwyżej ${MAX_SPRINT_DAYS} dni.`],
      });
    }
    const updated = await this.deps.uow.repos.sprints.update(sprint.id, input);
    await this.deps.events.publish({ projectId, topic: "sprints", entityId: sprint.id });
    return toSprintDto(updated);
  }

  /** Deleting a sprint keeps its tasks: they return to the product backlog. Active sprints must be closed first. */
  async delete(projectId: string, userId: string, sprintId: string): Promise<void> {
    await requireProjectAccess(this.deps.uow.repos, projectId, userId, "sprint.manage");
    const sprint = await this.requireSprint(projectId, sprintId);
    if (sprint.status === "active") throw new ConflictError("Najpierw zamknij aktywny sprint.");
    await this.deps.uow.repos.sprints.delete(sprint.id);
    await this.deps.events.publish({ projectId, topic: "sprints", entityId: sprint.id });
  }

  async start(projectId: string, userId: string, sprintId: string): Promise<SprintDto> {
    await requireProjectAccess(this.deps.uow.repos, projectId, userId, "sprint.manage");
    const sprint = await this.requireSprint(projectId, sprintId);
    if (sprint.status !== "planned") throw new ConflictError("Można rozpocząć tylko zaplanowany sprint.");
    const active = await this.deps.uow.repos.sprints.findActive(projectId);
    if (active) throw new ConflictError(`Trwa już sprint „${active.name}”. Zamknij go, zanim rozpoczniesz kolejny.`);
    const started = await this.deps.uow.repos.sprints.update(sprint.id, { status: "active", startedAt: this.deps.now() });
    await this.deps.events.publish({ projectId, topic: "sprints", entityId: sprint.id });
    return toSprintDto(started);
  }

  /** Closes the active sprint; unfinished tasks go back to the product backlog. */
  async close(projectId: string, userId: string, sprintId: string): Promise<{ sprint: SprintDto; releasedTasks: number }> {
    await requireProjectAccess(this.deps.uow.repos, projectId, userId, "sprint.manage");
    const sprint = await this.requireSprint(projectId, sprintId);
    if (sprint.status !== "active") throw new ConflictError("Można zamknąć tylko aktywny sprint.");
    const result = await this.deps.uow.transaction(async (repos) => {
      const releasedTasks = await repos.tasks.releaseUnfinishedFromSprint(sprint.id);
      const closed = await repos.sprints.update(sprint.id, { status: "closed", closedAt: this.deps.now() });
      return { sprint: toSprintDto(closed), releasedTasks };
    });
    await this.deps.events.publish({ projectId, topic: "sprints", entityId: sprint.id });
    return result;
  }

  async burndown(projectId: string, userId: string, sprintId: string): Promise<BurndownDto> {
    await requireProjectAccess(this.deps.uow.repos, projectId, userId, "project.view");
    const sprint = await this.requireSprint(projectId, sprintId);
    const tasks = await this.deps.uow.repos.tasks.listForSprint(sprint.id);
    const result = computeBurndown({
      startDate: sprint.startDate,
      endDate: sprint.endDate,
      today: toDayKey(this.deps.now()),
      tasks,
    });
    return { sprintId: sprint.id, ...result };
  }

  private async requireSprint(projectId: string, sprintId: string): Promise<SprintRow> {
    const sprint = await this.deps.uow.repos.sprints.findById(projectId, sprintId);
    if (!sprint) throw new NotFoundError("Nie znaleziono sprintu.");
    return sprint;
  }
}
