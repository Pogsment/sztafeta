import { updateProjectSchema, uuidParam } from "@/shared/schemas";
import { authedRoute, json, noContent, parseBody, parseParam } from "@/server/http/api-handler";

type Params = { projectId: string };

/** GET /api/projects/{projectId} - project details with members and the active sprint. */
export const GET = authedRoute<Params>(async ({ params, services, user }) => {
  const projectId = parseParam(params.projectId, uuidParam);
  return json({ project: await services.projects.get(projectId, user.id) });
});

/** PATCH /api/projects/{projectId} - rename or describe the project (owner only). */
export const PATCH = authedRoute<Params>(async ({ request, params, services, user }) => {
  const projectId = parseParam(params.projectId, uuidParam);
  const input = await parseBody(request, updateProjectSchema);
  return json({ project: await services.projects.update(projectId, user.id, input) });
});

/** DELETE /api/projects/{projectId} - deletes the project with all its data (owner only). */
export const DELETE = authedRoute<Params>(async ({ params, services, user }) => {
  await services.projects.delete(parseParam(params.projectId, uuidParam), user.id);
  return noContent();
});
