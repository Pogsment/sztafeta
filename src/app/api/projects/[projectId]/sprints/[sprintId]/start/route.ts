import { uuidParam } from "@/shared/schemas";
import { authedRoute, json, parseParam } from "@/server/http/api-handler";

type Params = { projectId: string; sprintId: string };

/** POST .../sprints/{sprintId}/start - starts a planned sprint (one active sprint at a time). */
export const POST = authedRoute<Params>(async ({ params, services, user }) => {
  const sprint = await services.sprints.start(parseParam(params.projectId, uuidParam), user.id, parseParam(params.sprintId, uuidParam));
  return json({ sprint });
});
