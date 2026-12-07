import { z } from "zod";
import {
  POKER_DECK,
  POKER_ROUND_STATUSES,
  PROJECT_ROLES,
  SPRINT_STATUSES,
  TASK_PRIORITIES,
  TASK_STATUSES,
} from "@/domain/model";

/**
 * Response shapes of the REST API (data transfer objects).
 * Declared as zod schemas so that the same definitions give us TypeScript types for the
 * client and JSON Schemas for the OpenAPI document. Timestamps are ISO 8601 strings.
 */

export const userDto = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.string(),
  isGuest: z.boolean(),
});
export type UserDto = z.infer<typeof userDto>;

export const memberDto = z.object({
  userId: z.uuid(),
  name: z.string(),
  email: z.string(),
  role: z.enum(PROJECT_ROLES),
  joinedAt: z.string(),
});
export type MemberDto = z.infer<typeof memberDto>;

export const sprintDto = z.object({
  id: z.uuid(),
  projectId: z.uuid(),
  name: z.string(),
  goal: z.string(),
  startDate: z.string().describe("YYYY-MM-DD"),
  endDate: z.string().describe("YYYY-MM-DD"),
  status: z.enum(SPRINT_STATUSES),
  startedAt: z.string().nullable(),
  closedAt: z.string().nullable(),
});
export type SprintDto = z.infer<typeof sprintDto>;

export const projectSummaryDto = z.object({
  id: z.uuid(),
  name: z.string(),
  key: z.string(),
  description: z.string(),
  role: z.enum(PROJECT_ROLES),
  memberCount: z.number().int(),
  openTaskCount: z.number().int(),
  activeSprintName: z.string().nullable(),
});
export type ProjectSummaryDto = z.infer<typeof projectSummaryDto>;

export const projectDto = z.object({
  id: z.uuid(),
  name: z.string(),
  key: z.string(),
  description: z.string(),
  role: z.enum(PROJECT_ROLES).describe("Role of the requesting user"),
  inviteCode: z.string(),
  version: z.number().int(),
  members: z.array(memberDto),
  activeSprint: sprintDto.nullable(),
});
export type ProjectDto = z.infer<typeof projectDto>;

export const taskDto = z.object({
  id: z.uuid(),
  projectId: z.uuid(),
  number: z.number().int(),
  key: z.string().describe("Human-facing key, e.g. SZT-14"),
  title: z.string(),
  description: z.string(),
  status: z.enum(TASK_STATUSES),
  position: z.number(),
  priority: z.enum(TASK_PRIORITIES),
  estimate: z.number().int().nullable(),
  labels: z.array(z.string()),
  assigneeId: z.uuid().nullable(),
  sprintId: z.uuid().nullable(),
  createdById: z.uuid().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  completedAt: z.string().nullable(),
  commentCount: z.number().int(),
  hasOpenPokerRound: z.boolean(),
});
export type TaskDto = z.infer<typeof taskDto>;

export const commentDto = z.object({
  id: z.uuid(),
  taskId: z.uuid(),
  authorId: z.uuid().nullable(),
  authorName: z.string().nullable(),
  body: z.string(),
  createdAt: z.string(),
});
export type CommentDto = z.infer<typeof commentDto>;

export const burndownDto = z.object({
  sprintId: z.uuid(),
  totalPoints: z.number(),
  completedPoints: z.number(),
  remainingPoints: z.number(),
  points: z.array(z.object({ date: z.string(), ideal: z.number(), remaining: z.number().nullable() })),
});
export type BurndownDto = z.infer<typeof burndownDto>;

export const pokerSummaryDto = z.object({
  totalVotes: z.number().int(),
  numericVotes: z.number().int(),
  unsureVotes: z.number().int(),
  average: z.number().nullable(),
  median: z.number().nullable(),
  min: z.number().nullable(),
  max: z.number().nullable(),
  spreadSteps: z.number().int().nullable(),
  consensus: z.boolean(),
  wideSpread: z.boolean(),
  suggested: z.number().int().nullable(),
  distribution: z.array(z.object({ card: z.enum(POKER_DECK), count: z.number().int() })),
});

export const pokerRoundDto = z.object({
  id: z.uuid(),
  taskId: z.uuid(),
  status: z.enum(POKER_ROUND_STATUSES),
  startedById: z.uuid().nullable(),
  startedByName: z.string().nullable(),
  finalEstimate: z.number().int().nullable(),
  createdAt: z.string(),
  canControl: z.boolean().describe("Whether the requesting user may reveal, accept or cancel this round"),
  myVote: z.enum(POKER_DECK).nullable(),
  participants: z.array(
    z.object({
      userId: z.uuid(),
      name: z.string(),
      hasVoted: z.boolean(),
      vote: z.enum(POKER_DECK).nullable().describe("Only present after the cards are revealed"),
    }),
  ),
  summary: pokerSummaryDto.nullable().describe("Only present after the cards are revealed"),
});
export type PokerRoundDto = z.infer<typeof pokerRoundDto>;

export const pokerStateDto = z.object({ round: pokerRoundDto.nullable() });
export type PokerStateDto = z.infer<typeof pokerStateDto>;

export const apiErrorDto = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    fieldErrors: z.record(z.string(), z.array(z.string())).optional(),
  }),
});
export type ApiErrorBody = z.infer<typeof apiErrorDto>;
