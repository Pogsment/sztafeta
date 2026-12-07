import { NextResponse } from "next/server";
import { clientIp, publicRoute } from "@/server/http/api-handler";
import { setSessionCookie } from "@/server/http/session-cookie";
import { toUserDto } from "@/server/services/mappers";

/** POST /api/auth/demo - creates a fresh guest account with a sample project and logs it in (rate limited per IP). */
export const POST = publicRoute(async ({ request, services }) => {
  const { user, token, expiresAt, projectId } = await services.demo.createDemoAccount(clientIp(request));
  const response = NextResponse.json({ user: toUserDto(user), projectId }, { status: 201 });
  setSessionCookie(response, token, expiresAt);
  return response;
});
