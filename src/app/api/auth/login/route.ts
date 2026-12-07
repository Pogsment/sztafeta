import { NextResponse } from "next/server";
import { loginSchema } from "@/shared/schemas";
import { clientIp, parseBody, publicRoute } from "@/server/http/api-handler";
import { setSessionCookie } from "@/server/http/session-cookie";
import { toUserDto } from "@/server/services/mappers";

/** POST /api/auth/login - e-mail + password login, throttled against brute force. */
export const POST = publicRoute(async ({ request, services }) => {
  const input = await parseBody(request, loginSchema);
  const { user, token, expiresAt } = await services.auth.login(input, clientIp(request));
  const response = NextResponse.json({ user: toUserDto(user) });
  setSessionCookie(response, token, expiresAt);
  return response;
});
