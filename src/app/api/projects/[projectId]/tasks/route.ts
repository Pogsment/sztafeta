import { createTaskSchema, uuidParam } from "@/shared/schemas";
import { authedRoute, json, parseBody, parseParam } from "@/server/http/api-handler";

type Params = { projectId: string };

/** GET /api/projects/{projectId}/tasks - all tasks of the project, ordered by column and position. */
export const GET = authedRoute<Params>(async ({ params, services, user }) => {
  return json({ tasks: await services.tasks.list(parseParam(params.projectId, uuidParam), user.id) });
});

/** POST /api/projects/{projectId}/tasks - creates a task at the end of its column. */
export const POST = authedRoute<Params>(async ({ request, params, services, user }) => {
  const projectId = parseParam(params.projectId, uuidParam);
  const input = await parseBody(request, createTaskSchema);
  return json({ task: await services.tasks.create(projectId, user.id, input) }, 201);
});
