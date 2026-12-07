import { updateSprintSchema, uuidParam } from "@/shared/schemas";
import { authedRoute, json, noContent, parseBody, parseParam } from "@/server/http/api-handler";

type Params = { projectId: string; sprintId: string };

/** PATCH /api/projects/{projectId}/sprints/{sprintId} - edits name, goal or dates of an open sprint. */
export const PATCH = authedRoute<Params>(async ({ request, params, services, user }) => {
  const input = await parseBody(request, updateSprintSchema);
  const sprint = await services.sprints.update(parseParam(params.projectId, uuidParam), user.id, parseParam(params.sprintId, uuidParam), input);
  return json({ sprint });
});

/** DELETE /api/projects/{projectId}/sprints/{sprintId} - its tasks return to the backlog. */
export const DELETE = authedRoute<Params>(async ({ params, services, user }) => {
  await services.sprints.delete(parseParam(params.projectId, uuidParam), user.id, parseParam(params.sprintId, uuidParam));
  return noContent();
});
