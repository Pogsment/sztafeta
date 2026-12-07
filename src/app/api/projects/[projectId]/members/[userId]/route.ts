import { uuidParam } from "@/shared/schemas";
import { authedRoute, noContent, parseParam } from "@/server/http/api-handler";

type Params = { projectId: string; userId: string };

/** DELETE /api/projects/{projectId}/members/{userId} - owner removes a member, or a member leaves. */
export const DELETE = authedRoute<Params>(async ({ params, services, user }) => {
  await services.projects.removeMember(parseParam(params.projectId, uuidParam), user.id, parseParam(params.userId, uuidParam));
  return noContent();
});
