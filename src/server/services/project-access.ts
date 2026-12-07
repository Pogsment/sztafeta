import { can, type ProjectAction } from "@/domain/permissions";
import type { ProjectRole } from "@/domain/model";
import type { ProjectRow } from "@/server/db/schema";
import { ForbiddenError, NotFoundError } from "@/server/errors";
import type { Repositories } from "@/server/repositories";

export interface ProjectAccess {
  project: ProjectRow;
  userId: string;
  role: ProjectRole;
}

export const PROJECT_NOT_FOUND = "Nie znaleziono projektu albo nie należysz do jego zespołu.";

/**
 * Authorisation guard used by every project-scoped service method.
 * Non-members get 404 (the project's existence is not revealed); members without the
 * required role get 403.
 */
export async function requireProjectAccess(
  repos: Pick<Repositories, "projects">,
  projectId: string,
  userId: string,
  action: ProjectAction,
): Promise<ProjectAccess> {
  const [project, membership] = await Promise.all([
    repos.projects.findById(projectId),
    repos.projects.findMembership(projectId, userId),
  ]);
  if (!project || !membership) throw new NotFoundError(PROJECT_NOT_FOUND);
  if (!can(membership.role, action)) throw new ForbiddenError();
  return { project, userId, role: membership.role };
}
