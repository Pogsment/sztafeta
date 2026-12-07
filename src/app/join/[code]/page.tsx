import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter } from "@/components/layout/chrome";
import { PublicHeader } from "@/components/layout/public-header";
import { JoinProjectButton } from "@/components/projects/join-project-button";
import { buttonClasses } from "@/components/ui/button";
import { plural } from "@/shared/labels";
import { getServices } from "@/server/container";
import { AppError } from "@/server/errors";
import { getCurrentUser } from "@/server/http/current-user";

export const metadata: Metadata = { title: "Zaproszenie do projektu" };

export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const services = await getServices();
  const user = await getCurrentUser();

  let invite: Awaited<ReturnType<typeof services.projects.previewInvite>> | null = null;
  let problem: string | null = null;
  try {
    invite = await services.projects.previewInvite(code);
  } catch (error) {
    if (!(error instanceof AppError)) throw error;
    problem = error.message;
  }

  const returnTo = `/join/${encodeURIComponent(code)}`;

  return (
    <div className="flex min-h-dvh flex-col">
      <PublicHeader showAuthLinks={!user} />
      <main id="main" className="flex flex-1 items-start justify-center px-4 py-16">
        <div className="w-full max-w-md rounded-xl border border-line bg-surface p-6">
          {invite ? (
            <>
              <p className="font-mono text-[13px] text-ink-subtle">{invite.projectKey}</p>
              <h1 className="mt-1 text-xl font-semibold">Dołącz do projektu „{invite.projectName}”</h1>
              <p className="mt-2 text-sm text-ink-muted">
                W zespole {plural(invite.memberCount, "jest", "są", "jest")} {invite.memberCount}{" "}
                {plural(invite.memberCount, "osoba", "osoby", "osób")}.
              </p>
              <div className="mt-6 flex flex-wrap gap-2">
                {user ? (
                  <JoinProjectButton code={code} />
                ) : (
                  <>
                    <Link href={`/login?next=${encodeURIComponent(returnTo)}`} className={buttonClasses("primary")}>
                      Zaloguj się, aby dołączyć
                    </Link>
                    <Link href={`/register?next=${encodeURIComponent(returnTo)}`} className={buttonClasses("secondary")}>
                      Załóż konto
                    </Link>
                  </>
                )}
              </div>
            </>
          ) : (
            <>
              <h1 className="text-xl font-semibold">Nie znaleźliśmy tego zaproszenia</h1>
              <p className="mt-2 text-sm text-ink-muted">{problem}</p>
              <Link href={user ? "/projects" : "/"} className={buttonClasses("secondary", "md", "mt-6")}>
                {user ? "Wróć do projektów" : "Strona główna"}
              </Link>
            </>
          )}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
