"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, errorMessage } from "@/client/api-client";
import { useHydrated } from "@/client/use-hydrated";
import { Button } from "@/components/ui/button";

/**
 * One click: a fresh guest account with its own sample project.
 * Errors (e.g. the per-IP demo limit, 429) are shown right below the button.
 */
export function DemoButton({ variant = "primary", className = "" }: { variant?: "primary" | "secondary"; className?: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Before hydration a click would do nothing; keep the button visibly inactive until it works.
  const hydrated = useHydrated();

  return (
    <>
      <Button
        variant={variant}
        loading={pending}
        disabled={!hydrated}
        className={className}
        onClick={async () => {
          setPending(true);
          setError(null);
          try {
            const { projectId } = await api.post<{ projectId: string }>("/api/auth/demo");
            router.push(`/projects/${projectId}`);
            router.refresh();
          } catch (err) {
            setError(errorMessage(err));
            setPending(false);
          }
        }}
      >
        {pending ? "Przygotowujemy projekt demo…" : "Wypróbuj demo"}
      </Button>
      {error ? (
        // basis-full puts the message on its own line when the button sits in a wrapping row.
        <p role="alert" className="basis-full text-sm text-danger" data-testid="demo-error">
          {error}
        </p>
      ) : null}
    </>
  );
}
