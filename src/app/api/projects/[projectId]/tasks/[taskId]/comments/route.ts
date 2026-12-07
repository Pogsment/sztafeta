import { createCommentSchema, uuidParam } from "@/shared/schemas";
import { authedRoute, json, parseBody, parseParam } from "@/server/http/api-handler";

type Params = { projectId: string; taskId: string };

/** GET /api/projects/{projectId}/tasks/{taskId}/comments - oldest first. */
export const GET = authedRoute<Params>(async ({ params, services, user }) => {
  const comments = await services.comments.list(parseParam(params.projectId, uuidParam), user.id, parseParam(params.taskId, uuidParam));
  return json({ comments });
});

/** POST /api/projects/{projectId}/tasks/{taskId}/comments */
export const POST = authedRoute<Params>(async ({ request, params, services, user }) => {
  const input = await parseBody(request, createCommentSchema);
  const comment = await services.comments.create(parseParam(params.projectId, uuidParam), user.id, parseParam(params.taskId, uuidParam), input);
  return json({ comment }, 201);
});
