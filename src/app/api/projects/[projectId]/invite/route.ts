import { uuidParam } from "@/shared/schemas";
import { authedRoute, json, parseParam } from "@/server/http/api-handler";

type Params = { projectId: string };

/** POST /api/projects/{projectId}/invite - generates a new invite code; the old one stops working (owner only). */
export const POST = authedRoute<Params>(async ({ params, services, user }) => {
  return json(await services.projects.regenerateInvite(parseParam(params.projectId, uuidParam), user.id));
});
