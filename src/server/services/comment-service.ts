import { canDeleteComment } from "@/domain/permissions";
import type { CommentDto } from "@/shared/dto";
import { createCommentSchema, type CreateCommentInput } from "@/shared/schemas";
import { ForbiddenError, NotFoundError } from "@/server/errors";
import { toCommentDto } from "./mappers";
import { requireProjectAccess } from "./project-access";
import { TASK_NOT_FOUND } from "./task-service";
import type { ServiceDeps } from "./types";

/** Comments on tasks. */
export class CommentService {
  constructor(private readonly deps: ServiceDeps) {}

  async list(projectId: string, userId: string, taskId: string): Promise<CommentDto[]> {
    const { repos } = this.deps.uow;
    await requireProjectAccess(repos, projectId, userId, "project.view");
    await this.requireTask(projectId, taskId);
    return (await repos.comments.listForTask(taskId)).map(toCommentDto);
  }

  async create(projectId: string, userId: string, taskId: string, rawInput: CreateCommentInput): Promise<CommentDto> {
    const input = createCommentSchema.parse(rawInput);
    const { repos } = this.deps.uow;
    await requireProjectAccess(repos, projectId, userId, "comment.create");
    await this.requireTask(projectId, taskId);
    const comment = await repos.comments.create({ taskId, authorId: userId, body: input.body });
    await this.deps.events.publish({ projectId, topic: "comments", entityId: taskId });
    const author = await repos.users.findById(userId);
    return toCommentDto({ ...comment, authorName: author?.name ?? null });
  }

  async delete(projectId: string, userId: string, taskId: string, commentId: string): Promise<void> {
    const { repos } = this.deps.uow;
    const access = await requireProjectAccess(repos, projectId, userId, "project.view");
    await this.requireTask(projectId, taskId);
    const comment = await repos.comments.findById(taskId, commentId);
    if (!comment) throw new NotFoundError("Nie znaleziono komentarza.");
    if (!canDeleteComment({ userId, role: access.role }, comment.authorId)) {
      throw new ForbiddenError("Możesz usuwać tylko własne komentarze.");
    }
    await repos.comments.delete(comment.id);
    await this.deps.events.publish({ projectId, topic: "comments", entityId: taskId });
  }

  private async requireTask(projectId: string, taskId: string): Promise<void> {
    if (!(await this.deps.uow.repos.tasks.findById(projectId, taskId))) throw new NotFoundError(TASK_NOT_FOUND);
  }
}
