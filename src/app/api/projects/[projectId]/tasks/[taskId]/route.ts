import { updateTaskSchema, uuidParam } from "@/shared/schemas";
import { authedRoute, json, noContent, parseBody, parseParam } from "@/server/http/api-handler";

type Params = { projectId: string; taskId: string };

/** GET /api/projects/{projectId}/tasks/{taskId} */
export const GET = authedRoute<Params>(async ({ params, services, user }) => {
  const task = await services.tasks.get(parseParam(params.projectId, uuidParam), user.id, parseParam(params.taskId, uuidParam));
  return json({ task });
});

/** PATCH /api/projects/{projectId}/tasks/{taskId} - partial update of task fields. */
export const PATCH = authedRoute<Params>(async ({ request, params, services, user }) => {
  const input = await parseBody(request, updateTaskSchema);
  const task = await services.tasks.update(parseParam(params.projectId, uuidParam), user.id, parseParam(params.taskId, uuidParam), input);
  return json({ task });
});

/** DELETE /api/projects/{projectId}/tasks/{taskId} */
export const DELETE = authedRoute<Params>(async ({ params, services, user }) => {
  await services.tasks.delete(parseParam(params.projectId, uuidParam), user.id, parseParam(params.taskId, uuidParam));
  return noContent();
});
