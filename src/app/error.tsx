"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Button, buttonClasses } from "@/components/ui/button";

/** Error boundary for unexpected failures while rendering a page. */
export default function ErrorPage({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main id="main" className="flex min-h-dvh items-center justify-center px-4 py-16">
      <div className="max-w-md text-center">
        <h1 className="text-2xl font-semibold tracking-tight">Coś poszło nie tak</h1>
        <p className="mt-2 text-sm text-ink-muted">
          Nie udało się wyświetlić tej strony. Spróbuj ponownie – jeśli problem wróci, odśwież stronę za kilka minut.
        </p>
        {error.digest ? <p className="mt-2 font-mono text-[12px] text-ink-subtle">Kod błędu: {error.digest}</p> : null}
        <div className="mt-6 flex justify-center gap-2">
          <Button variant="primary" onClick={() => retry()}>
            Spróbuj ponownie
          </Button>
          <Link href="/projects" className={buttonClasses("secondary")}>
            Moje projekty
          </Link>
        </div>
      </div>
    </main>
  );
}
