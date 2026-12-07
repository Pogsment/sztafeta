import { NextResponse } from "next/server";
import { publicRoute } from "@/server/http/api-handler";
import { clearSessionCookie, readSessionToken } from "@/server/http/session-cookie";

/** POST /api/auth/logout - ends the current session (idempotent). */
export const POST = publicRoute(async ({ request, services }) => {
  await services.auth.logout(readSessionToken(request));
  const response = new NextResponse(null, { status: 204 });
  clearSessionCookie(response);
  return response;
});
