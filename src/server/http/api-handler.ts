import { NextResponse, type NextRequest } from "next/server";
import { ZodError, z, type ZodType } from "zod";
import type { ApiErrorBody } from "@/shared/dto";
import { getServices, type Services } from "@/server/container";
import type { UserRow } from "@/server/db/schema";
import { AppError, ForbiddenError, TooManyRequestsError, UnauthorizedError, ValidationError } from "@/server/errors";
import { readSessionToken } from "./session-cookie";

/**
 * Route handler wrappers (decorators around every API endpoint). They take care of the
 * cross-cutting concerns so that each route file only maps HTTP to one service call:
 *
 *  - same-origin check for state-changing requests (CSRF defence on top of SameSite cookies),
 *  - resolving the session cookie to a user (for authenticated endpoints),
 *  - translating thrown errors into the uniform JSON error body and status code.
 */

interface RouteContext<P> {
  params: Promise<P>;
}

export interface PublicHandlerContext<P> {
  request: NextRequest;
  params: P;
  services: Services;
}

export interface AuthedHandlerContext<P> extends PublicHandlerContext<P> {
  user: UserRow;
}

export function publicRoute<P = Record<string, never>>(handler: (ctx: PublicHandlerContext<P>) => Promise<Response>) {
  return async (request: NextRequest, context: RouteContext<P>): Promise<Response> =>
    withErrorHandling(async () => {
      assertSameOrigin(request);
      const services = await getServices();
      return handler({ request, params: await context.params, services });
    });
}

export function authedRoute<P = Record<string, never>>(handler: (ctx: AuthedHandlerContext<P>) => Promise<Response>) {
  return async (request: NextRequest, context: RouteContext<P>): Promise<Response> =>
    withErrorHandling(async () => {
      assertSameOrigin(request);
      const services = await getServices();
      const user = await services.auth.authenticate(readSessionToken(request));
      if (!user) throw new UnauthorizedError();
      return handler({ request, params: await context.params, services, user });
    });
}

/** Reads and validates a JSON body. Invalid JSON and schema violations become 400 responses. */
export async function parseBody<T extends ZodType>(request: NextRequest, schema: T): Promise<z.output<T>> {
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    throw new ValidationError("Treść żądania musi być poprawnym JSON-em.");
  }
  return schema.parse(json);
}

/** Validates route parameters (ids in the URL); a malformed id is simply "not found". */
export function parseParam<T extends ZodType>(value: string, schema: T): z.output<T> {
  const result = schema.safeParse(value);
  if (!result.success) throw new NotFoundParamError();
  return result.data;
}

class NotFoundParamError extends AppError {
  readonly status = 404;
  readonly code = "NOT_FOUND";
  constructor() {
    super("Nie znaleziono zasobu.");
  }
}

export function json<T>(data: T, init?: number | ResponseInit): NextResponse {
  return NextResponse.json(data, typeof init === "number" ? { status: init } : init);
}

export function noContent(): NextResponse {
  return new NextResponse(null, { status: 204 });
}

export function errorResponse(status: number, code: string, message: string, fieldErrors?: Record<string, string[]>): NextResponse {
  const body: ApiErrorBody = { error: { code, message, ...(fieldErrors ? { fieldErrors } : {}) } };
  return NextResponse.json(body, { status });
}

async function withErrorHandling(run: () => Promise<Response>): Promise<Response> {
  try {
    const response = await run();
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return toErrorResponse(error);
  }
}

export function toErrorResponse(error: unknown): NextResponse {
  if (error instanceof ZodError) {
    const flattened = z.flattenError(error);
    const fieldErrors = Object.fromEntries(
      Object.entries(flattened.fieldErrors).filter((entry): entry is [string, string[]] => Array.isArray(entry[1])),
    );
    const message = flattened.formErrors[0] ?? "Popraw zaznaczone pola.";
    return errorResponse(400, "VALIDATION_ERROR", message, fieldErrors);
  }
  if (error instanceof ValidationError) {
    return errorResponse(error.status, error.code, error.message, error.fieldErrors);
  }
  if (error instanceof TooManyRequestsError) {
    const response = errorResponse(error.status, error.code, error.message);
    response.headers.set("Retry-After", String(error.retryAfterSeconds));
    return response;
  }
  if (error instanceof AppError) {
    return errorResponse(error.status, error.code, error.message);
  }
  console.error("[api] unexpected error", error);
  return errorResponse(500, "INTERNAL_ERROR", "Coś poszło nie tak po naszej stronie. Spróbuj ponownie za chwilę.");
}

/**
 * Rejects state-changing requests whose Origin header points at another site.
 * Browsers always send Origin on cross-origin POST/PATCH/DELETE, so this blocks CSRF even
 * for clients that would ignore SameSite cookies.
 */
function assertSameOrigin(request: NextRequest): void {
  if (request.method === "GET" || request.method === "HEAD" || request.method === "OPTIONS") return;
  const origin = request.headers.get("origin");
  if (!origin) return; // Non-browser clients (curl, tests) do not send Origin.
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new ForbiddenError("Nieprawidłowe pochodzenie żądania.");
  }
  if (!host || originHost !== host) throw new ForbiddenError("Żądanie z innej domeny zostało odrzucone.");
}

/** Best-effort client IP for login throttling (Vercel sets x-forwarded-for). */
export function clientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
}
