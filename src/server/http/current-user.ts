import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getServices } from "@/server/container";
import type { UserRow } from "@/server/db/schema";
import { SESSION_COOKIE } from "./session-cookie";

/** The logged-in user for the current request (memoised per request), or null. */
export const getCurrentUser = cache(async (): Promise<UserRow | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const services = await getServices();
  return services.auth.authenticate(token);
});

/** For protected pages: redirects to the login page (and back afterwards) when not logged in. */
export async function requireUser(returnTo?: string): Promise<UserRow> {
  const user = await getCurrentUser();
  if (!user) redirect(returnTo ? `/login?next=${encodeURIComponent(returnTo)}` : "/login");
  return user;
}
