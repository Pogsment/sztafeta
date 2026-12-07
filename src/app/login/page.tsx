import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DemoButton } from "@/components/auth/demo-button";
import { LoginForm } from "@/components/auth/auth-forms";
import { safeNextPath } from "@/shared/navigation";
import { AuthCard } from "@/components/layout/auth-card";
import { getCurrentUser } from "@/server/http/current-user";

export const metadata: Metadata = { title: "Logowanie" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  if (await getCurrentUser()) redirect(safeNextPath(next));

  return (
    <AuthCard
      title="Witaj z powrotem"
      subtitle="Zaloguj się, żeby wrócić do swoich projektów."
      aside={
        <div className="flex flex-col items-center gap-2 text-center">
          <p className="text-sm text-ink-muted">Chcesz się tylko rozejrzeć?</p>
          <DemoButton variant="secondary" className="w-full" />
        </div>
      }
    >
      <LoginForm next={next} />
    </AuthCard>
  );
}
