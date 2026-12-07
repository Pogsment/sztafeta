import { decideMemberRemoval } from "@/domain/permissions";
import type { MemberDto, ProjectDto, ProjectSummaryDto } from "@/shared/dto";
import { createProjectSchema, updateProjectSchema, type CreateProjectInput, type UpdateProjectInput } from "@/shared/schemas";
import { generateInviteCode, normalizeInviteCode } from "@/server/auth/tokens";
import { ConflictError, ForbiddenError, NotFoundError } from "@/server/errors";
import { toMemberDto, toSprintDto } from "./mappers";
import { requireProjectAccess } from "./project-access";
import type { ServiceDeps } from "./types";

const REMOVAL_MESSAGES = {
  "not-owner": "Tylko właściciel projektu może usuwać inne osoby.",
  "owner-cannot-leave": "Właściciel nie może opuścić projektu. Możesz za to usunąć cały projekt.",
  "cannot-remove-owner": "Nie można usunąć właściciela projektu.",
} as const;

/** Projects, membership, invitations. */
export class ProjectService {
  constructor(private readonly deps: ServiceDeps) {}

  async listForUser(userId: string): Promise<ProjectSummaryDto[]> {
    return this.deps.uow.repos.projects.listForUser(userId);
  }

  async create(userId: string, input: CreateProjectInput): Promise<ProjectDto> {
    const data = createProjectSchema.parse(input);
    if (await this.deps.uow.repos.projects.isKeyUsedByUser(userId, data.key)) {
      throw new ConflictError(`Masz już projekt z kluczem ${data.key}. Wybierz inny klucz, żeby zadania się nie myliły.`);
    }
    const project = await this.deps.uow.transaction(async (repos) => {
      const created = await repos.projects.create({ ...data, inviteCode: generateInviteCode() });
      await repos.projects.addMember(created.id, userId, "owner");
      return created;
    });
    return this.get(project.id, userId);
  }

  async get(projectId: string, userId: string): Promise<ProjectDto> {
    const { repos } = this.deps.uow;
    const access = await requireProjectAccess(repos, projectId, userId, "project.view");
    const [members, activeSprint] = await Promise.all([
      repos.projects.listMembers(projectId),
      repos.sprints.findActive(projectId),
    ]);
    const { project } = access;
    return {
      id: project.id,
      name: project.name,
      key: project.key,
      description: project.description,
      role: access.role,
      inviteCode: project.inviteCode,
      version: project.version,
      members: members.map(toMemberDto),
      activeSprint: activeSprint ? toSprintDto(activeSprint) : null,
    };
  }

  async update(projectId: string, userId: string, rawInput: UpdateProjectInput): Promise<ProjectDto> {
    const input = updateProjectSchema.parse(rawInput);
    await requireProjectAccess(this.deps.uow.repos, projectId, userId, "project.update");
    await this.deps.uow.repos.projects.update(projectId, input);
    await this.deps.events.publish({ projectId, topic: "project" });
    return this.get(projectId, userId);
  }

  async delete(projectId: string, userId: string): Promise<void> {
    await requireProjectAccess(this.deps.uow.repos, projectId, userId, "project.delete");
    await this.deps.uow.repos.projects.delete(projectId);
  }

  async getVersion(projectId: string, userId: string): Promise<number> {
    const access = await requireProjectAccess(this.deps.uow.repos, projectId, userId, "project.view");
    return access.project.version;
  }

  async listMembers(projectId: string, userId: string): Promise<MemberDto[]> {
    await requireProjectAccess(this.deps.uow.repos, projectId, userId, "project.view");
    return (await this.deps.uow.repos.projects.listMembers(projectId)).map(toMemberDto);
  }

  async regenerateInvite(projectId: string, userId: string): Promise<{ inviteCode: string }> {
    await requireProjectAccess(this.deps.uow.repos, projectId, userId, "invite.regenerate");
    const project = await this.deps.uow.repos.projects.update(projectId, { inviteCode: generateInviteCode() });
    await this.deps.events.publish({ projectId, topic: "project" });
    return { inviteCode: project.inviteCode };
  }

  /** Public preview shown on the invitation page before joining. */
  async previewInvite(code: string): Promise<{ projectId: string; projectName: string; projectKey: string; memberCount: number }> {
    const { repos } = this.deps.uow;
    const project = await repos.projects.findByInviteCode(normalizeInviteCode(code));
    if (!project) throw new NotFoundError("To zaproszenie jest nieaktualne. Poproś właściciela projektu o nowy link.");
    const members = await repos.projects.listMembers(project.id);
    return { projectId: project.id, projectName: project.name, projectKey: project.key, memberCount: members.length };
  }

  async join(code: string, userId: string): Promise<{ projectId: string; alreadyMember: boolean }> {
    const { repos } = this.deps.uow;
    const project = await repos.projects.findByInviteCode(normalizeInviteCode(code));
    if (!project) throw new NotFoundError("To zaproszenie jest nieaktualne. Poproś właściciela projektu o nowy link.");
    if (await repos.projects.findMembership(project.id, userId)) {
      return { projectId: project.id, alreadyMember: true };
    }
    await repos.projects.addMember(project.id, userId, "member");
    await this.deps.events.publish({ projectId: project.id, topic: "members" });
    return { projectId: project.id, alreadyMember: false };
  }

  /** Owner removes a member, or a member leaves the project. */
  async removeMember(projectId: string, actorId: string, targetUserId: string): Promise<void> {
    const { repos } = this.deps.uow;
    const actor = await requireProjectAccess(repos, projectId, actorId, "project.view");
    const target = await repos.projects.findMembership(projectId, targetUserId);
    if (!target) throw new NotFoundError("Ta osoba nie należy do projektu.");
    const decision = decideMemberRemoval({ userId: actorId, role: actor.role }, { userId: targetUserId, role: target.role });
    if (!decision.allowed) throw new ForbiddenError(REMOVAL_MESSAGES[decision.reason]);
    await this.deps.uow.transaction(async (tx) => {
      await tx.projects.unassignMember(projectId, targetUserId);
      await tx.projects.removeMember(projectId, targetUserId);
    });
    await this.deps.events.publish({ projectId, topic: "members" });
  }
}
