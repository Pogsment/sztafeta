import { uuidParam } from "@/shared/schemas";
import { authedRoute, json, parseParam } from "@/server/http/api-handler";

type Params = { projectId: string; taskId: string; roundId: string };

/** POST .../poker/{roundId}/reveal - reveals all cards at once (round starter or owner). */
export const POST = authedRoute<Params>(async ({ params, services, user }) => {
  return json(await services.poker.reveal(parseParam(params.projectId, uuidParam), user.id, parseParam(params.taskId, uuidParam), parseParam(params.roundId, uuidParam)));
});
