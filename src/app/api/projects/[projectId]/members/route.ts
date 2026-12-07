import { uuidParam } from "@/shared/schemas";
import { authedRoute, json, parseParam } from "@/server/http/api-handler";

type Params = { projectId: string };

/** GET /api/projects/{projectId}/members */
export const GET = authedRoute<Params>(async ({ params, services, user }) => {
  const projectId = parseParam(params.projectId, uuidParam);
  return json({ members: await services.projects.listMembers(projectId, user.id) });
});
