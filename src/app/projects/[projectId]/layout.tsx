import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense, cache } from "react";
import { ProjectShell } from "@/components/project/project-shell";
import { ProjectProvider } from "@/components/project/project-store";
import { uuidParam } from "@/shared/schemas";
import { getServices } from "@/server/container";
import { NotFoundError } from "@/server/errors";
import { requireUser } from "@/server/http/current-user";

type Params = { projectId: string };

// Memoised per request: used by both generateMetadata and the layout.
const loadProject = cache(async (projectId: string, userId: string) => {
  if (!uuidParam.safeParse(projectId).success) notFound();
  const services = await getServices();
  try {
    const [project, tasks, sprints] = await Promise.all([
      services.projects.get(projectId, userId),
      services.tasks.list(projectId, userId),
      services.sprints.list(projectId, userId),
    ]);
    return { project, tasks, sprints };
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
});

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { projectId } = await params;
  const user = await requireUser(`/projects/${projectId}`);
  const { project } = await loadProject(projectId, user.id);
  return { title: project.name };
}

/** Everything inside a project shares one client-side store, seeded here with server-rendered data. */
export default async function ProjectLayout({ children, params }: { children: React.ReactNode; params: Promise<Params> }) {
  const { projectId } = await params;
  const user = await requireUser(`/projects/${projectId}`);
  const snapshot = await loadProject(projectId, user.id);

  return (
    <Suspense>
      <ProjectProvider initial={snapshot} currentUser={{ id: user.id, name: user.name, isGuest: user.isGuest }}>
        <ProjectShell>{children}</ProjectShell>
      </ProjectProvider>
    </Suspense>
  );
}
