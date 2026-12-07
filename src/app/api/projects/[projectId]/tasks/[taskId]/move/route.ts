import { moveTaskSchema, uuidParam } from "@/shared/schemas";
import { authedRoute, json, parseBody, parseParam } from "@/server/http/api-handler";

type Params = { projectId: string; taskId: string };

/** POST /api/projects/{projectId}/tasks/{taskId}/move - drag and drop: target column and index. */
export const POST = authedRoute<Params>(async ({ request, params, services, user }) => {
  const input = await parseBody(request, moveTaskSchema);
  const task = await services.tasks.move(parseParam(params.projectId, uuidParam), user.id, parseParam(params.taskId, uuidParam), input);
  return json({ task });
});
