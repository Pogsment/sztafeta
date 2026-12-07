import { createProjectSchema } from "@/shared/schemas";
import { authedRoute, json, parseBody } from "@/server/http/api-handler";

/** GET /api/projects - projects the user belongs to. */
export const GET = authedRoute(async ({ services, user }) => json({ projects: await services.projects.listForUser(user.id) }));

/** POST /api/projects - creates a project; the creator becomes its owner. */
export const POST = authedRoute(async ({ request, services, user }) => {
  const input = await parseBody(request, createProjectSchema);
  return json({ project: await services.projects.create(user.id, input) }, 201);
});
