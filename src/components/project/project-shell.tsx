"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo, SiteFooter } from "@/components/layout/chrome";
import { UserMenu } from "@/components/layout/user-menu";
import { TaskCreateDialog } from "@/components/task/task-create-dialog";
import { TaskDetailDialog } from "@/components/task/task-detail-dialog";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { AvatarGroup } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { ConfirmProvider } from "@/components/ui/confirm";
import { formatSprintRange } from "@/shared/labels";
import { useProject } from "./project-store";

export function ProjectShell({ children }: { children: React.ReactNode }) {
  const { project, currentUser, openCreateTask, closeTask, realtimeKind } = useProject();
  const pathname = usePathname();
  const base = `/projects/${project.id}`;
  const tabs = [
    { href: base, label: "Tablica" },
    { href: `${base}/backlog`, label: "Backlog i sprinty" },
    { href: `${base}/settings`, label: "Zespół i ustawienia" },
  ];

  return (
    <ConfirmProvider>
      <div className="flex min-h-dvh flex-col">
        <header className="border-b border-line bg-bg">
          <div className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2 sm:px-6">
            <Logo href="/projects" compact />
            <span className="text-line-strong" aria-hidden>
              /
            </span>
            <div className="flex min-w-0 items-center gap-2">
              <Link href="/projects" className="truncate rounded text-[15px] font-semibold hover:underline" title="Wszystkie projekty">
                {project.name}
              </Link>
              <span className="hidden rounded border border-line-strong px-1.5 font-mono text-[11px] text-ink-subtle sm:inline">
                {project.key}
              </span>
            </div>
            {project.activeSprint ? (
              <Link
                href={`${base}/backlog`}
                className="hidden items-center gap-1.5 rounded-md border border-line px-2 py-1 text-[13px] text-ink-muted hover:border-line-strong md:inline-flex"
              >
                <span className="font-medium text-ink">{project.activeSprint.name}</span>
                <span className="text-ink-subtle">{formatSprintRange(project.activeSprint.startDate, project.activeSprint.endDate)}</span>
              </Link>
            ) : (
              <span className="hidden text-[13px] text-ink-subtle md:inline">Brak aktywnego sprintu</span>
            )}
            <div className="flex-1" />
            <div className="hidden sm:block">
              <AvatarGroup names={project.members.map((m) => m.name)} />
            </div>
            <Button variant="primary" onClick={() => openCreateTask({})}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
                <path d="M12 5v14M5 12h14" strokeLinecap="round" />
              </svg>
              Nowe zadanie
            </Button>
            <ThemeToggle />
            <UserMenu name={currentUser.name} isGuest={currentUser.isGuest} />
          </div>
          <nav aria-label="Widoki projektu" className="flex items-center gap-1 overflow-x-auto px-3 sm:px-5">
            {tabs.map((tab) => {
              const active = pathname === tab.href;
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  onClick={closeTask}
                  aria-current={active ? "page" : undefined}
                  className={`relative shrink-0 rounded-t-md px-3 py-2.5 text-sm whitespace-nowrap ${
                    active ? "font-medium text-ink after:absolute after:inset-x-2 after:-bottom-px after:h-0.5 after:bg-accent" : "text-ink-muted hover:text-ink"
                  }`}
                >
                  {tab.label}
                </Link>
              );
            })}
            <div className="flex-1" />
            <span
              className="hidden shrink-0 items-center gap-1.5 text-[12px] text-ink-subtle sm:inline-flex"
              title={realtimeKind === "supabase" ? "Zmiany przychodzą przez Supabase Realtime" : "Zmiany sprawdzane co kilka sekund"}
            >
              <span className="size-1.5 rounded-full bg-success" aria-hidden />
              Na żywo
            </span>
          </nav>
        </header>
        <main id="main" className="flex min-h-0 flex-1 flex-col">
          {children}
        </main>
        <SiteFooter />
        <TaskCreateDialog />
        <TaskDetailDialog />
      </div>
    </ConfirmProvider>
  );
}
