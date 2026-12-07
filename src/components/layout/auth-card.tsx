import { SiteFooter } from "./chrome";
import { PublicHeader } from "./public-header";

/** Centered card layout for the login and registration pages. */
export function AuthCard({ title, subtitle, children, aside }: { title: string; subtitle: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <PublicHeader showAuthLinks={false} />
      <main id="main" className="flex flex-1 items-start justify-center px-4 py-12 sm:py-20">
        <div className="w-full max-w-sm">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="mt-1 text-sm text-ink-muted">{subtitle}</p>
          <div className="mt-6 rounded-xl border border-line bg-surface p-5">{children}</div>
          {aside ? <div className="mt-6">{aside}</div> : null}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
