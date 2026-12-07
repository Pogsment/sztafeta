import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { getServices } from "@/server/container";
import { errorResponse } from "@/server/http/api-handler";

export const dynamic = "force-dynamic";

/**
 * GET /api/cron/daily - called once a day by Vercel Cron (see vercel.json).
 * Vercel sends `Authorization: Bearer <CRON_SECRET>`; anything else is rejected.
 * Removes expired demo accounts and, by querying the database, keeps a free Supabase project awake.
 */
export async function GET(request: NextRequest): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  if (!secret) return errorResponse(503, "CRON_NOT_CONFIGURED", "Zmienna CRON_SECRET nie jest ustawiona.");
  if (!isAuthorized(request.headers.get("authorization"), `Bearer ${secret}`)) {
    return errorResponse(401, "UNAUTHORIZED", "Brak uprawnień.");
  }
  const services = await getServices();
  const report = await services.maintenance.runDaily();
  return Response.json({ status: "ok", ...report }, { headers: { "Cache-Control": "no-store" } });
}

function isAuthorized(actual: string | null, expected: string): boolean {
  if (!actual) return false;
  const a = Buffer.from(actual);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
