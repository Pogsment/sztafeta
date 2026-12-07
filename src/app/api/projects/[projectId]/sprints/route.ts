import { createSprintSchema, uuidParam } from "@/shared/schemas";
import { authedRoute, json, parseBody, parseParam } from "@/server/http/api-handler";

type Params = { projectId: string };

/** GET /api/projects/{projectId}/sprints - all sprints, oldest first. */
export const GET = authedRoute<Params>(async ({ params, services, user }) => {
  return json({ sprints: await services.sprints.list(parseParam(params.projectId, uuidParam), user.id) });
});

/** POST /api/projects/{projectId}/sprints - plans a new sprint. */
export const POST = authedRoute<Params>(async ({ request, params, services, user }) => {
  const input = await parseBody(request, createSprintSchema);
  return json({ sprint: await services.sprints.create(parseParam(params.projectId, uuidParam), user.id, input) }, 201);
});
