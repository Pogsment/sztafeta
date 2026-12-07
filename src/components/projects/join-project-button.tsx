"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, errorMessage } from "@/client/api-client";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

export function JoinProjectButton({ code }: { code: string }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, setPending] = useState(false);

  return (
    <Button
      variant="primary"
      loading={pending}
      onClick={async () => {
        setPending(true);
        try {
          const result = await api.post<{ projectId: string; alreadyMember: boolean }>(`/api/invites/${encodeURIComponent(code)}`);
          toast.show(result.alreadyMember ? "Już należysz do tego projektu." : "Witaj w zespole!", "success");
          router.push(`/projects/${result.projectId}`);
        } catch (error) {
          toast.show(errorMessage(error), "error");
          setPending(false);
        }
      }}
    >
      Dołącz do projektu
    </Button>
  );
}
