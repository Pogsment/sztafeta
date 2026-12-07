import { uuidParam } from "@/shared/schemas";
import { authedRoute, json, parseParam } from "@/server/http/api-handler";

type Params = { projectId: string };

/**
 * GET /api/projects/{projectId}/version - the project's change counter.
 * Polled by the realtime fallback transport; a changed value means "refetch".
 */
export const GET = authedRoute<Params>(async ({ params, services, user }) => {
  const projectId = parseParam(params.projectId, uuidParam);
  return json({ version: await services.projects.getVersion(projectId, user.id) });
});
