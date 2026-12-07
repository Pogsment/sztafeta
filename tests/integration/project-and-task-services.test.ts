import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "@/server/errors";
import { createTestEnv, registerUser, type TestEnv } from "../helpers/test-env";

describe("ProjectService and TaskService", () => {
  let env: TestEnv;
  let ownerId: string;
  let memberId: string;
  let outsiderId: string;
  let projectId: string;

  beforeAll(async () => {
    env = await createTestEnv();
    ownerId = (await registerUser(env.services, "Owner")).id;
    memberId = (await registerUser(env.services, "Member")).id;
    outsiderId = (await registerUser(env.services, "Outsider")).id;
  });
  afterAll(() => env.handle.close());

  it("creates a project with its creator as the owner", async () => {
    const project = await env.services.projects.create(ownerId, { name: "Sztafeta", key: "szt" });
    projectId = project.id;
    expect(project).toMatchObject({ key: "SZT", role: "owner" });
    expect(project.members).toHaveLength(1);
    expect(project.inviteCode).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  });

  it("does not let the same user reuse a project key", async () => {
    await expect(env.services.projects.create(ownerId, { name: "Inny", key: "SZT" })).rejects.toBeInstanceOf(ConflictError);
  });

  it("hides the project from non-members", async () => {
    await expect(env.services.projects.get(projectId, outsiderId)).rejects.toBeInstanceOf(NotFoundError);
    await expect(env.services.tasks.list(projectId, outsiderId)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("lets people join with the invite code", async () => {
    const project = await env.services.projects.get(projectId, ownerId);
    const preview = await env.services.projects.previewInvite(project.inviteCode.toLowerCase());
    expect(preview.projectName).toBe("Sztafeta");
    const joined = await env.services.projects.join(project.inviteCode, memberId);
    expect(joined).toEqual({ projectId, alreadyMember: false });
    expect((await env.services.projects.join(project.inviteCode, memberId)).alreadyMember).toBe(true);
    const asMember = await env.services.projects.get(projectId, memberId);
    expect(asMember.role).toBe("member");
  });

  it("restricts project administration to the owner", async () => {
    await expect(env.services.projects.update(projectId, memberId, { name: "Przejęty" })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(env.services.projects.regenerateInvite(projectId, memberId)).rejects.toBeInstanceOf(ForbiddenError);
    const updated = await env.services.projects.update(projectId, ownerId, { description: "Opis" });
    expect(updated.description).toBe("Opis");
  });

  it("numbers tasks per project and appends them to their column", async () => {
    const a = await env.services.tasks.create(projectId, ownerId, { title: "Pierwsze", status: "todo" });
    const b = await env.services.tasks.create(projectId, memberId, { title: "Drugie", status: "todo", assigneeId: memberId, estimate: 5 });
    expect(a.key).toBe("SZT-1");
    expect(b.key).toBe("SZT-2");
    expect(b.position).toBeGreaterThan(a.position);
    expect(b).toMatchObject({ assigneeId: memberId, estimate: 5, createdById: memberId });
    expect(env.events.signals.at(-1)).toMatchObject({ projectId, topic: "board", entityId: b.id });
  });

  it("rejects an assignee from outside the project", async () => {
    await expect(
      env.services.tasks.create(projectId, ownerId, { title: "X", assigneeId: outsiderId }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("moves tasks within and between columns and tracks completion", async () => {
    const c = await env.services.tasks.create(projectId, ownerId, { title: "Trzecie", status: "todo" });
    // Move "Trzecie" to the top of "todo".
    await env.services.tasks.move(projectId, ownerId, c.id, { status: "todo", index: 0 });
    let titles = (await env.services.tasks.list(projectId, ownerId)).filter((t) => t.status === "todo").map((t) => t.title);
    expect(titles).toEqual(["Trzecie", "Pierwsze", "Drugie"]);

    // Move it to "done": it gets a completion timestamp.
    const done = await env.services.tasks.move(projectId, ownerId, c.id, { status: "done", index: 0 });
    expect(done.status).toBe("done");
    expect(done.completedAt).toBe("2026-12-07T10:00:00.000Z");

    // And back: the timestamp is cleared.
    const back = await env.services.tasks.move(projectId, ownerId, c.id, { status: "in_progress", index: 0 });
    expect(back.completedAt).toBeNull();
    titles = (await env.services.tasks.list(projectId, ownerId)).filter((t) => t.status === "todo").map((t) => t.title);
    expect(titles).toEqual(["Pierwsze", "Drugie"]);
  });

  it("rebalances a column when positions get too close", async () => {
    const column = await env.services.projects.create(ownerId, { name: "Rebalans", key: "RB" });
    const x = await env.services.tasks.create(column.id, ownerId, { title: "x", status: "todo" });
    const y = await env.services.tasks.create(column.id, ownerId, { title: "y", status: "todo" });
    const z = await env.services.tasks.create(column.id, ownerId, { title: "z", status: "todo" });
    // Repeatedly squeeze tasks into the gap right after "x" until it must be rebalanced.
    for (let i = 0; i < 60; i += 1) {
      const mover = i % 2 === 0 ? z : y;
      await env.services.tasks.move(column.id, ownerId, mover.id, { status: "todo", index: 1 });
    }
    const tasks = (await env.services.tasks.list(column.id, ownerId)).filter((t) => t.status === "todo");
    expect(tasks.map((t) => t.title)).toEqual(["x", "y", "z"]);
    expect(tasks[0]!.id).toBe(x.id);
    const positions = tasks.map((t) => t.position);
    expect(new Set(positions).size).toBe(3);
  });

  it("updates task fields and comments, enforcing comment ownership", async () => {
    const task = await env.services.tasks.create(projectId, ownerId, { title: "Do komentowania" });
    const updated = await env.services.tasks.update(projectId, memberId, task.id, {
      title: "Nowy tytuł",
      priority: "high",
      labels: ["Frontend"],
    });
    expect(updated).toMatchObject({ title: "Nowy tytuł", priority: "high", labels: ["frontend"] });

    const comment = await env.services.comments.create(projectId, memberId, task.id, { body: "Zaczynam" });
    expect(comment.authorName).toBe("Member");
    const ownerComment = await env.services.comments.create(projectId, ownerId, task.id, { body: "Super" });
    await expect(env.services.comments.delete(projectId, memberId, task.id, ownerComment.id)).rejects.toBeInstanceOf(ForbiddenError);
    await env.services.comments.delete(projectId, ownerId, task.id, comment.id);
    expect(await env.services.comments.list(projectId, memberId, task.id)).toHaveLength(1);
    expect((await env.services.tasks.get(projectId, ownerId, task.id)).commentCount).toBe(1);

    await env.services.tasks.delete(projectId, memberId, task.id);
    await expect(env.services.tasks.get(projectId, ownerId, task.id)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("lets the owner remove a member, who loses access and assignments", async () => {
    const before = (await env.services.tasks.list(projectId, ownerId)).filter((t) => t.assigneeId === memberId);
    expect(before.length).toBeGreaterThan(0);
    await expect(env.services.projects.removeMember(projectId, memberId, ownerId)).rejects.toBeInstanceOf(ForbiddenError);
    await env.services.projects.removeMember(projectId, ownerId, memberId);
    await expect(env.services.projects.get(projectId, memberId)).rejects.toBeInstanceOf(NotFoundError);
    const after = (await env.services.tasks.list(projectId, ownerId)).filter((t) => t.assigneeId === memberId);
    expect(after).toHaveLength(0);
  });

  it("deletes a project only for the owner", async () => {
    const extra = await env.services.projects.create(ownerId, { name: "Do usunięcia", key: "DEL" });
    await env.services.projects.delete(extra.id, ownerId);
    await expect(env.services.projects.get(extra.id, ownerId)).rejects.toBeInstanceOf(NotFoundError);
  });
});
