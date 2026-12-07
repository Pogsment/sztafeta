import Link from "next/link";
import { SiteFooter } from "@/components/layout/chrome";
import { PublicHeader } from "@/components/layout/public-header";
import { buttonClasses } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col">
      <PublicHeader showAuthLinks={false} />
      <main id="main" className="flex flex-1 items-center justify-center px-4 py-16">
        <div className="max-w-md text-center">
          <p className="font-mono text-sm text-ink-subtle">404</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">Nie ma tu takiej strony</h1>
          <p className="mt-2 text-sm text-ink-muted">
            Link mógł być nieaktualny, projekt mógł zostać usunięty albo nie należysz do jego zespołu.
          </p>
          <div className="mt-6 flex justify-center gap-2">
            <Link href="/projects" className={buttonClasses("primary")}>
              Moje projekty
            </Link>
            <Link href="/" className={buttonClasses("secondary")}>
              Strona główna
            </Link>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
