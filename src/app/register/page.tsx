import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { RegisterForm } from "@/components/auth/auth-forms";
import { safeNextPath } from "@/shared/navigation";
import { AuthCard } from "@/components/layout/auth-card";
import { getCurrentUser } from "@/server/http/current-user";

export const metadata: Metadata = { title: "Załóż konto" };

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  if (await getCurrentUser()) redirect(safeNextPath(next));

  return (
    <AuthCard title="Załóż konto" subtitle="Konto jest darmowe. Potem utworzysz projekt albo dołączysz do zespołu.">
      <RegisterForm next={next} />
    </AuthCard>
  );
}
