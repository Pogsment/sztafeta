import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ConflictError, ForbiddenError } from "@/server/errors";
import { createTestEnv, registerUser, type TestEnv } from "../helpers/test-env";

describe("SprintService", () => {
  let env: TestEnv;
  let userId: string;
  let projectId: string;

  beforeAll(async () => {
    env = await createTestEnv();
    userId = (await registerUser(env.services)).id;
    projectId = (await env.services.projects.create(userId, { name: "Sprinty", key: "SPR" })).id;
  });
  afterAll(() => env.handle.close());

  it("runs a sprint from planning to closing and computes the burndown", async () => {
    const sprint = await env.services.sprints.create(projectId, userId, { name: "Sprint 1", startDate: "2026-12-07", endDate: "2026-12-11" });
    expect(sprint.status).toBe("planned");

    const a = await env.services.tasks.create(projectId, userId, { title: "A", status: "todo", estimate: 5, sprintId: sprint.id });
    const b = await env.services.tasks.create(projectId, userId, { title: "B", status: "todo", estimate: 3, sprintId: sprint.id });
    await env.services.tasks.create(projectId, userId, { title: "Poza sprintem", estimate: 8 });

    await env.services.sprints.start(projectId, userId, sprint.id);
    const second = await env.services.sprints.create(projectId, userId, { name: "Sprint 2", startDate: "2026-12-14", endDate: "2026-12-18" });
    await expect(env.services.sprints.start(projectId, userId, second.id)).rejects.toBeInstanceOf(ConflictError);

    env.clock.set("2026-12-08T12:00:00Z");
    await env.services.tasks.move(projectId, userId, a.id, { status: "done", index: 0 });
    env.clock.set("2026-12-09T12:00:00Z");

    const burndown = await env.services.sprints.burndown(projectId, userId, sprint.id);
    expect(burndown.totalPoints).toBe(8);
    expect(burndown.points.map((p) => p.remaining)).toEqual([8, 3, 3, null, null]);
    expect(burndown.points.map((p) => p.ideal)).toEqual([8, 6, 4, 2, 0]);

    const { sprint: closed, releasedTasks } = await env.services.sprints.close(projectId, userId, sprint.id);
    expect(closed.status).toBe("closed");
    expect(releasedTasks).toBe(1);
    expect((await env.services.tasks.get(projectId, userId, b.id)).sprintId).toBeNull();
    expect((await env.services.tasks.get(projectId, userId, a.id)).sprintId).toBe(sprint.id);

    await expect(
      env.services.tasks.update(projectId, userId, b.id, { sprintId: sprint.id }),
    ).rejects.toThrow();
  });

  it("refuses inverted date ranges on update", async () => {
    const sprint = await env.services.sprints.create(projectId, userId, { name: "S", startDate: "2026-12-20", endDate: "2026-12-24" });
    await expect(env.services.sprints.update(projectId, userId, sprint.id, { endDate: "2026-12-01" })).rejects.toThrow();
  });
});

describe("PokerService", () => {
  let env: TestEnv;
  let ownerId: string;
  let aliceId: string;
  let bobId: string;
  let projectId: string;
  let taskId: string;

  beforeAll(async () => {
    env = await createTestEnv();
    ownerId = (await registerUser(env.services, "Owner")).id;
    aliceId = (await registerUser(env.services, "Alice")).id;
    bobId = (await registerUser(env.services, "Bob")).id;
    const project = await env.services.projects.create(ownerId, { name: "Poker", key: "PKR" });
    projectId = project.id;
    await env.services.projects.join(project.inviteCode, aliceId);
    await env.services.projects.join(project.inviteCode, bobId);
    taskId = (await env.services.tasks.create(projectId, ownerId, { title: "Do wyceny" })).id;
  });
  afterAll(() => env.handle.close());

  it("hides votes until the reveal, then shows all of them with a summary", async () => {
    const started = await env.services.poker.start(projectId, aliceId, taskId);
    const roundId = started.round!.id;
    await expect(env.services.poker.start(projectId, bobId, taskId)).rejects.toBeInstanceOf(ConflictError);

    await env.services.poker.vote(projectId, aliceId, taskId, roundId, { value: "5" });
    const bobView = await env.services.poker.vote(projectId, bobId, taskId, roundId, { value: "8" });
    expect(bobView.round!.myVote).toBe("8");
    const aliceInBobView = bobView.round!.participants.find((p) => p.userId === aliceId)!;
    expect(aliceInBobView).toMatchObject({ hasVoted: true, vote: null });
    expect(bobView.round!.summary).toBeNull();
    expect(bobView.round!.canControl).toBe(false);

    // Only the starter (or the owner) may reveal.
    await expect(env.services.poker.reveal(projectId, bobId, taskId, roundId)).rejects.toBeInstanceOf(ForbiddenError);
    const revealed = await env.services.poker.reveal(projectId, aliceId, taskId, roundId);
    expect(revealed.round!.status).toBe("revealed");
    expect(revealed.round!.participants.map((p) => p.vote)).toEqual([null, "5", "8"]);
    expect(revealed.round!.summary).toMatchObject({ average: 6.5, suggested: 8, consensus: false });

    await expect(env.services.poker.vote(projectId, ownerId, taskId, roundId, { value: "3" })).rejects.toBeInstanceOf(ConflictError);

    await env.services.poker.accept(projectId, ownerId, taskId, roundId, { estimate: 8 });
    expect((await env.services.tasks.get(projectId, ownerId, taskId)).estimate).toBe(8);
    expect((await env.services.poker.getState(projectId, bobId, taskId)).round).toBeNull();
    expect(env.events.signals.filter((s) => s.topic === "poker").length).toBeGreaterThanOrEqual(4);
  });

  it("supports a re-vote and cancelling a round", async () => {
    const { round } = await env.services.poker.start(projectId, bobId, taskId);
    await env.services.poker.vote(projectId, bobId, taskId, round!.id, { value: "?" });
    await env.services.poker.reveal(projectId, bobId, taskId, round!.id);
    const again = await env.services.poker.revote(projectId, bobId, taskId, round!.id);
    expect(again.round!.id).not.toBe(round!.id);
    expect(again.round!.participants.every((p) => !p.hasVoted)).toBe(true);
    await env.services.poker.cancel(projectId, ownerId, taskId, again.round!.id);
    expect((await env.services.poker.getState(projectId, aliceId, taskId)).round).toBeNull();
  });

  it("refuses to reveal an empty round", async () => {
    const { round } = await env.services.poker.start(projectId, aliceId, taskId);
    await expect(env.services.poker.reveal(projectId, aliceId, taskId, round!.id)).rejects.toBeInstanceOf(ConflictError);
  });
});

describe("DemoService and MaintenanceService", () => {
  let env: TestEnv;

  beforeAll(async () => {
    env = await createTestEnv();
  });
  afterAll(() => env.handle.close());

  it("creates an isolated sandbox with realistic data per click", async () => {
    const first = await env.services.demo.createDemoAccount("203.0.113.1");
    const second = await env.services.demo.createDemoAccount("203.0.113.1");
    expect(first.user.id).not.toBe(second.user.id);
    expect(first.projectId).not.toBe(second.projectId);
    expect(first.user.isGuest).toBe(true);

    const project = await env.services.projects.get(first.projectId, first.user.id);
    expect(project.role).toBe("owner");
    expect(project.members).toHaveLength(4);
    expect(project.activeSprint?.name).toBe("Sprint 2");

    const tasks = await env.services.tasks.list(first.projectId, first.user.id);
    expect(tasks.length).toBeGreaterThanOrEqual(15);
    expect(new Set(tasks.map((t) => t.status))).toEqual(new Set(["backlog", "todo", "in_progress", "done"]));
    expect(tasks.some((t) => t.hasOpenPokerRound)).toBe(true);
    expect(tasks.some((t) => t.commentCount > 0)).toBe(true);

    const burndown = await env.services.sprints.burndown(first.projectId, first.user.id, project.activeSprint!.id);
    expect(burndown.totalPoints).toBeGreaterThan(burndown.remainingPoints);
    const actual = burndown.points.filter((p) => p.remaining !== null).map((p) => p.remaining!);
    expect(actual[0]).toBeGreaterThan(actual.at(-1)!);

    // The guest cannot see the other sandbox.
    await expect(env.services.projects.get(second.projectId, first.user.id)).rejects.toThrow();
  });

  it("removes guest accounts and their projects after seven days, keeping regular users", async () => {
    const regular = await registerUser(env.services, "Stały użytkownik");
    const regularProject = await env.services.projects.create(regular.id, { name: "Zostaje", key: "ZOS" });

    expect(await env.services.maintenance.runDaily()).toMatchObject({ deletedGuests: 0, deletedProjects: 0 });

    env.clock.advance(8 * 24 * 60 * 60 * 1000);
    const report = await env.services.maintenance.runDaily();
    expect(report.deletedGuests).toBe(8); // 2 sandboxes x (guest + 3 sample teammates)
    expect(report.deletedProjects).toBe(2);
    expect((await env.services.projects.get(regularProject.id, regular.id)).name).toBe("Zostaje");
  });
});
