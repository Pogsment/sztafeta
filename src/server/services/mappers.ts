import { formatTaskKey } from "@/domain/model";
import type { CommentDto, MemberDto, SprintDto, TaskDto, UserDto } from "@/shared/dto";
import type { SprintRow, UserRow } from "@/server/db/schema";
import type { CommentWithAuthor } from "@/server/repositories/comment-repository";
import type { MemberRow } from "@/server/repositories/project-repository";
import type { TaskListRow } from "@/server/repositories/task-repository";

/** Row -> DTO mappers: the only place where database rows are turned into API responses. */

export function toUserDto(user: UserRow): UserDto {
  return { id: user.id, name: user.name, email: user.email, isGuest: user.isGuest };
}

export function toMemberDto(member: MemberRow): MemberDto {
  return { ...member, joinedAt: member.joinedAt.toISOString() };
}

export function toSprintDto(sprint: SprintRow): SprintDto {
  return {
    id: sprint.id,
    projectId: sprint.projectId,
    name: sprint.name,
    goal: sprint.goal,
    startDate: sprint.startDate,
    endDate: sprint.endDate,
    status: sprint.status,
    startedAt: sprint.startedAt?.toISOString() ?? null,
    closedAt: sprint.closedAt?.toISOString() ?? null,
  };
}

export function toTaskDto(task: TaskListRow, projectKey: string): TaskDto {
  return {
    id: task.id,
    projectId: task.projectId,
    number: task.number,
    key: formatTaskKey(projectKey, task.number),
    title: task.title,
    description: task.description,
    status: task.status,
    position: task.position,
    priority: task.priority,
    estimate: task.estimate,
    labels: task.labels,
    assigneeId: task.assigneeId,
    sprintId: task.sprintId,
    createdById: task.createdById,
    createdAt: task.createdAt.toISOString(),
    updatedAt: task.updatedAt.toISOString(),
    completedAt: task.completedAt?.toISOString() ?? null,
    commentCount: task.commentCount,
    hasOpenPokerRound: task.hasOpenPokerRound,
  };
}

export function toCommentDto(comment: CommentWithAuthor): CommentDto {
  return {
    id: comment.id,
    taskId: comment.taskId,
    authorId: comment.authorId,
    authorName: comment.authorName,
    body: comment.body,
    createdAt: comment.createdAt.toISOString(),
  };
}
