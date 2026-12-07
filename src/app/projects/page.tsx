import type { Metadata } from "next";
import { SiteFooter } from "@/components/layout/chrome";
import { AppHeader } from "@/components/layout/app-header";
import { ProjectsOverview } from "@/components/projects/projects-overview";
import { getServices } from "@/server/container";
import { requireUser } from "@/server/http/current-user";

export const metadata: Metadata = { title: "Projekty" };

export default async function ProjectsPage() {
  const user = await requireUser("/projects");
  const services = await getServices();
  const projects = await services.projects.listForUser(user.id);

  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader user={user} />
      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        <ProjectsOverview initialProjects={projects} userName={user.name} />
      </main>
      <SiteFooter />
    </div>
  );
}
