"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, errorMessage } from "@/client/api-client";
import { Avatar } from "@/components/ui/avatar";
import { useToast } from "@/components/ui/toast";

/** Current user's avatar and a logout button. */
export function UserMenu({ name, isGuest }: { name: string; isGuest: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, setPending] = useState(false);

  return (
    <div className="flex items-center gap-2">
      <span className="hidden items-center gap-2 text-sm text-ink-muted md:inline-flex">
        <Avatar name={name} size={26} />
        <span className="max-w-40 truncate">{name}</span>
        {isGuest ? <span className="rounded border border-line-strong px-1.5 text-[11px] text-ink-subtle">demo</span> : null}
      </span>
      <button
        type="button"
        disabled={pending}
        onClick={async () => {
          setPending(true);
          try {
            await api.post("/api/auth/logout");
            router.push("/");
            router.refresh();
          } catch (error) {
            toast.show(errorMessage(error), "error");
            setPending(false);
          }
        }}
        className="inline-flex h-9 items-center rounded-md px-2.5 text-sm text-ink-muted hover:bg-surface-hover hover:text-ink disabled:opacity-60"
      >
        Wyloguj
      </button>
    </div>
  );
}
