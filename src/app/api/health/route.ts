import { getServices } from "@/server/container";
import { getDatabaseHandle } from "@/server/db/client";

export const dynamic = "force-dynamic";

/** GET /api/health - liveness plus a trivial database round trip. */
export async function GET(): Promise<Response> {
  const started = Date.now();
  try {
    const [services, handle] = await Promise.all([getServices(), getDatabaseHandle()]);
    await services.maintenance.healthCheck();
    return Response.json(
      { status: "ok", database: { driver: handle.driver, latencyMs: Date.now() - started } },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("[health] database check failed", error);
    return Response.json({ status: "error", database: null }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
