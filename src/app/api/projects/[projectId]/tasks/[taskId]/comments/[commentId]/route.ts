import { uuidParam } from "@/shared/schemas";
import { authedRoute, noContent, parseParam } from "@/server/http/api-handler";

type Params = { projectId: string; taskId: string; commentId: string };

/** DELETE /api/projects/{projectId}/tasks/{taskId}/comments/{commentId} - author or project owner. */
export const DELETE = authedRoute<Params>(async ({ params, services, user }) => {
  await services.comments.delete(
    parseParam(params.projectId, uuidParam),
    user.id,
    parseParam(params.taskId, uuidParam),
    parseParam(params.commentId, uuidParam),
  );
  return noContent();
});
