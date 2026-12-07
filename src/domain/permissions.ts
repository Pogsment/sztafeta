import type { ProjectRole } from "./model";

/**
 * Authorisation rules for project-scoped actions (policy table + a few ownership rules).
 * Services call these before every mutation; the UI uses the same functions to hide
 * controls a user cannot use, so both sides always agree.
 */

export type ProjectAction =
  | "project.view"
  | "project.update"
  | "project.delete"
  | "invite.view"
  | "invite.regenerate"
  | "member.remove"
  | "task.create"
  | "task.update"
  | "task.delete"
  | "comment.create"
  | "sprint.manage"
  | "poker.start"
  | "poker.vote";

const EVERY_MEMBER: readonly ProjectRole[] = ["owner", "member"];
const OWNER_ONLY: readonly ProjectRole[] = ["owner"];

const POLICY: Readonly<Record<ProjectAction, readonly ProjectRole[]>> = {
  "project.view": EVERY_MEMBER,
  "project.update": OWNER_ONLY,
  "project.delete": OWNER_ONLY,
  "invite.view": EVERY_MEMBER,
  "invite.regenerate": OWNER_ONLY,
  "member.remove": OWNER_ONLY,
  "task.create": EVERY_MEMBER,
  "task.update": EVERY_MEMBER,
  "task.delete": EVERY_MEMBER,
  "comment.create": EVERY_MEMBER,
  "sprint.manage": EVERY_MEMBER,
  "poker.start": EVERY_MEMBER,
  "poker.vote": EVERY_MEMBER,
};

export function can(role: ProjectRole | null | undefined, action: ProjectAction): boolean {
  return role !== null && role !== undefined && POLICY[action].includes(role);
}

/** Comments can be deleted by their author or by the project owner. */
export function canDeleteComment(actor: { userId: string; role: ProjectRole }, authorId: string | null): boolean {
  return actor.role === "owner" || (authorId !== null && authorId === actor.userId);
}

/** A poker round is revealed, accepted or cancelled by whoever started it, or by the owner. */
export function canControlPokerRound(actor: { userId: string; role: ProjectRole }, startedById: string | null): boolean {
  return actor.role === "owner" || (startedById !== null && startedById === actor.userId);
}

export type MemberRemovalDecision =
  | { allowed: true }
  | { allowed: false; reason: "not-owner" | "owner-cannot-leave" | "cannot-remove-owner" };

/**
 * The owner may remove other members; any member may leave (remove themselves),
 * except the owner, who would leave the project without anyone in charge.
 */
export function decideMemberRemoval(
  actor: { userId: string; role: ProjectRole },
  target: { userId: string; role: ProjectRole },
): MemberRemovalDecision {
  if (actor.userId === target.userId) {
    return target.role === "owner" ? { allowed: false, reason: "owner-cannot-leave" } : { allowed: true };
  }
  if (actor.role !== "owner") return { allowed: false, reason: "not-owner" };
  if (target.role === "owner") return { allowed: false, reason: "cannot-remove-owner" };
  return { allowed: true };
}
