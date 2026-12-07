import { NextResponse } from "next/server";
import { registerSchema } from "@/shared/schemas";
import { clientIp, parseBody, publicRoute } from "@/server/http/api-handler";
import { setSessionCookie } from "@/server/http/session-cookie";
import { toUserDto } from "@/server/services/mappers";

/** POST /api/auth/register - creates an account and logs the user in (rate limited per IP). */
export const POST = publicRoute(async ({ request, services }) => {
  const input = await parseBody(request, registerSchema);
  const { user, token, expiresAt } = await services.auth.register(input, clientIp(request));
  const response = NextResponse.json({ user: toUserDto(user) }, { status: 201 });
  setSessionCookie(response, token, expiresAt);
  return response;
});
