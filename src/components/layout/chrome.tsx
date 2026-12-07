import Link from "next/link";

/** Logo: a baton passed between two runners, reduced to two offset bars. */
export function Logo({ href = "/", compact = false }: { href?: string; compact?: boolean }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2 rounded-md text-ink" aria-label="Sztafeta – strona główna">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
        <rect x="3" y="5" width="11" height="4" rx="2" fill="var(--accent)" />
        <rect x="10" y="15" width="11" height="4" rx="2" fill="currentColor" />
        <path d="M14 7h3a2 2 0 0 1 2 2v2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
      {compact ? null : <span className="text-[15px] font-semibold tracking-tight">Sztafeta</span>}
    </Link>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-6 text-[13px] text-ink-subtle sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>
          Sztafeta – projekt zaliczeniowy. Autorzy: <span className="text-ink-muted">Mateusz Sment i Paula Chrapek</span>.
        </p>
        <nav aria-label="Stopka" className="flex gap-4">
          <Link href="/o-projekcie" className="rounded hover:text-ink">
            O projekcie
          </Link>
          <Link href="/api-docs" className="rounded hover:text-ink">
            Dokumentacja API
          </Link>
        </nav>
      </div>
    </footer>
  );
}
