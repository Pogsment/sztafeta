import { uuidParam } from "@/shared/schemas";
import { authedRoute, json, parseParam } from "@/server/http/api-handler";

type Params = { projectId: string; taskId: string };

/** GET /api/projects/{projectId}/tasks/{taskId}/poker - the open estimation round as seen by the caller. */
export const GET = authedRoute<Params>(async ({ params, services, user }) => {
  return json(await services.poker.getState(parseParam(params.projectId, uuidParam), user.id, parseParam(params.taskId, uuidParam)));
});

/** POST /api/projects/{projectId}/tasks/{taskId}/poker - starts a new estimation round. */
export const POST = authedRoute<Params>(async ({ params, services, user }) => {
  return json(await services.poker.start(parseParam(params.projectId, uuidParam), user.id, parseParam(params.taskId, uuidParam)), 201);
});
