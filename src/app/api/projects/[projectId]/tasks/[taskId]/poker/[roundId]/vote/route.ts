import { pokerVoteSchema, uuidParam } from "@/shared/schemas";
import { authedRoute, json, parseBody, parseParam } from "@/server/http/api-handler";

type Params = { projectId: string; taskId: string; roundId: string };

/** POST .../poker/{roundId}/vote - casts or changes the caller's vote while the round is open. */
export const POST = authedRoute<Params>(async ({ request, params, services, user }) => {
  const input = await parseBody(request, pokerVoteSchema);
  return json(await services.poker.vote(parseParam(params.projectId, uuidParam), user.id, parseParam(params.taskId, uuidParam), parseParam(params.roundId, uuidParam), input));
});
