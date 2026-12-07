import { buildOpenApiDocument } from "@/server/http/openapi";

/** GET /api/openapi.json - OpenAPI 3.1 description of this API. */
export function GET(request: Request): Response {
  const origin = new URL(request.url).origin;
  return Response.json(buildOpenApiDocument(origin), { headers: { "Cache-Control": "no-store" } });
}
