import { authedRoute, json, publicRoute } from "@/server/http/api-handler";

type Params = { code: string };

/** GET /api/invites/{code} - public preview of the project behind an invite code. */
export const GET = publicRoute<Params>(async ({ params, services }) => json({ invite: await services.projects.previewInvite(params.code) }));

/** POST /api/invites/{code} - joins the project as a member (idempotent). */
export const POST = authedRoute<Params>(async ({ params, services, user }) => json(await services.projects.join(params.code, user.id)));
