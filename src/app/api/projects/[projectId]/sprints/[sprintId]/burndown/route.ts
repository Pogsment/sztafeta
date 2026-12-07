import { uuidParam } from "@/shared/schemas";
import { authedRoute, json, parseParam } from "@/server/http/api-handler";

type Params = { projectId: string; sprintId: string };

/** GET .../sprints/{sprintId}/burndown - remaining story points per day and the ideal line. */
export const GET = authedRoute<Params>(async ({ params, services, user }) => {
  const burndown = await services.sprints.burndown(parseParam(params.projectId, uuidParam), user.id, parseParam(params.sprintId, uuidParam));
  return json({ burndown });
});
