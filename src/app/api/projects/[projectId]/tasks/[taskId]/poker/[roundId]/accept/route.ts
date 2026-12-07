import { acceptEstimateSchema, uuidParam } from "@/shared/schemas";
import { authedRoute, json, parseBody, parseParam } from "@/server/http/api-handler";

type Params = { projectId: string; taskId: string; roundId: string };

/** POST .../poker/{roundId}/accept - saves the final estimate on the task and closes the round (round starter or owner). */
export const POST = authedRoute<Params>(async ({ request, params, services, user }) => {
  const input = await parseBody(request, acceptEstimateSchema);
  return json(await services.poker.accept(parseParam(params.projectId, uuidParam), user.id, parseParam(params.taskId, uuidParam), parseParam(params.roundId, uuidParam), input));
});
