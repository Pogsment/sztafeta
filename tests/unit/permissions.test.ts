import { describe, expect, it } from "vitest";
import { can, canControlPokerRound, canDeleteComment, decideMemberRemoval } from "@/domain/permissions";

describe("can", () => {
  it("lets every member work with tasks, sprints and poker", () => {
    for (const action of ["task.create", "task.update", "task.delete", "sprint.manage", "poker.start", "poker.vote"] as const) {
      expect(can("member", action)).toBe(true);
      expect(can("owner", action)).toBe(true);
    }
  });

  it("reserves project administration for the owner", () => {
    for (const action of ["project.update", "project.delete", "member.remove", "invite.regenerate"] as const) {
      expect(can("owner", action)).toBe(true);
      expect(can("member", action)).toBe(false);
    }
  });

  it("denies everything to non-members", () => {
    expect(can(null, "project.view")).toBe(false);
    expect(can(undefined, "task.create")).toBe(false);
  });
});

describe("ownership rules", () => {
  const owner = { userId: "o", role: "owner" as const };
  const member = { userId: "m", role: "member" as const };

  it("lets authors and the owner delete comments", () => {
    expect(canDeleteComment(member, "m")).toBe(true);
    expect(canDeleteComment(member, "x")).toBe(false);
    expect(canDeleteComment(owner, "x")).toBe(true);
    expect(canDeleteComment(member, null)).toBe(false);
  });

  it("lets the round starter and the owner control a poker round", () => {
    expect(canControlPokerRound(member, "m")).toBe(true);
    expect(canControlPokerRound(member, "o")).toBe(false);
    expect(canControlPokerRound(owner, "m")).toBe(true);
  });
});

describe("decideMemberRemoval", () => {
  const owner = { userId: "o", role: "owner" as const };
  const member = { userId: "m", role: "member" as const };
  const other = { userId: "x", role: "member" as const };

  it("allows the owner to remove a member", () => {
    expect(decideMemberRemoval(owner, member)).toEqual({ allowed: true });
  });

  it("allows a member to leave", () => {
    expect(decideMemberRemoval(member, member)).toEqual({ allowed: true });
  });

  it("does not let a member remove someone else", () => {
    expect(decideMemberRemoval(member, other)).toEqual({ allowed: false, reason: "not-owner" });
  });

  it("does not let the owner leave or be removed", () => {
    expect(decideMemberRemoval(owner, owner)).toEqual({ allowed: false, reason: "owner-cannot-leave" });
    expect(decideMemberRemoval({ userId: "o2", role: "owner" }, owner)).toEqual({ allowed: false, reason: "cannot-remove-owner" });
  });
});
