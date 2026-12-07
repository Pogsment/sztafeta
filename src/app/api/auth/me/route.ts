import { authedRoute, json } from "@/server/http/api-handler";
import { toUserDto } from "@/server/services/mappers";

/** GET /api/auth/me - the logged-in user. */
export const GET = authedRoute(async ({ user }) => json({ user: toUserDto(user) }));
