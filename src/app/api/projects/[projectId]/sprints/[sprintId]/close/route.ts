import { uuidParam } from "@/shared/schemas";
import { authedRoute, json, parseParam } from "@/server/http/api-handler";

type Params = { projectId: string; sprintId: string };

/** POST .../sprints/{sprintId}/close - closes the active sprint; unfinished tasks return to the backlog. */
export const POST = authedRoute<Params>(async ({ params, services, user }) => {
  const result = await services.sprints.close(parseParam(params.projectId, uuidParam), user.id, parseParam(params.sprintId, uuidParam));
  return json(result);
});
