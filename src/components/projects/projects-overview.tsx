"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/client/api-client";
import { useFormErrors } from "@/client/use-form-errors";
import { suggestProjectKey } from "@/domain/model";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { FormError, TextAreaField, TextField } from "@/components/ui/field";
import type { ProjectDto, ProjectSummaryDto } from "@/shared/dto";
import { ROLE_LABELS, plural } from "@/shared/labels";
import { createProjectSchema } from "@/shared/schemas";

export function ProjectsOverview({ initialProjects, userName }: { initialProjects: ProjectSummaryDto[]; userName: string }) {
  const [creating, setCreating] = useState(false);
  const firstName = userName.split(" ")[0];

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Projekty</h1>
          <p className="mt-1 text-sm text-ink-muted">Cześć, {firstName}! Wybierz projekt albo zacznij nowy.</p>
        </div>
        <Button variant="primary" onClick={() => setCreating(true)}>
          Nowy projekt
        </Button>
      </div>

      {initialProjects.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line-strong px-6 py-12 text-center">
          <h2 className="text-base font-medium">Zacznij od pierwszego projektu</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-ink-muted">
            Utwórz projekt i zaproś zespół linkiem, albo dołącz do istniejącego projektu kodem zaproszenia od kolegi.
          </p>
          <Button variant="primary" className="mt-5" onClick={() => setCreating(true)}>
            Utwórz projekt
          </Button>
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-label="Twoje projekty">
          {initialProjects.map((project) => (
            <li key={project.id}>
              <Link
                href={`/projects/${project.id}`}
                className="flex h-full flex-col rounded-xl border border-line bg-surface p-4 transition-colors hover:border-line-strong"
              >
                <div className="flex items-center gap-2">
                  <span className="rounded border border-line-strong px-1.5 font-mono text-[12px] text-ink-muted">{project.key}</span>
                  <span className="text-[12px] text-ink-subtle">{ROLE_LABELS[project.role]}</span>
                </div>
                <h2 className="mt-3 font-medium">{project.name}</h2>
                {project.description ? <p className="mt-1 line-clamp-2 text-sm text-ink-muted">{project.description}</p> : null}
                <div className="mt-auto flex flex-wrap gap-x-3 gap-y-1 pt-4 text-[13px] text-ink-subtle">
                  <span>
                    {project.openTaskCount} {plural(project.openTaskCount, "otwarte zadanie", "otwarte zadania", "otwartych zadań")}
                  </span>
                  <span>
                    {project.memberCount} {plural(project.memberCount, "osoba", "osoby", "osób")}
                  </span>
                  {project.activeSprintName ? <span>Trwa: {project.activeSprintName}</span> : null}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <JoinProjectForm />
      <CreateProjectDialog open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}

function CreateProjectDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const form = useFormErrors();
  const [values, setValues] = useState({ name: "", key: "", description: "" });
  const [keyTouched, setKeyTouched] = useState(false);
  const [pending, setPending] = useState(false);

  return (
    <Dialog open={open} onClose={onClose} title="Nowy projekt" description="Klucz projektu pojawi się w numerach zadań, np. SZT-14.">
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={async (event) => {
          event.preventDefault();
          const input = form.validate(createProjectSchema, values);
          if (!input) return;
          setPending(true);
          try {
            const { project } = await api.post<{ project: ProjectDto }>("/api/projects", input);
            router.push(`/projects/${project.id}`);
          } catch (error) {
            form.handleApiError(error);
            setPending(false);
          }
        }}
      >
        <TextField
          label="Nazwa projektu"
          value={values.name}
          autoFocus
          error={form.fieldErrors.name}
          onChange={(e) => {
            const name = e.target.value;
            setValues((v) => ({ ...v, name, key: keyTouched ? v.key : name.trim() ? suggestProjectKey(name) : "" }));
          }}
        />
        <TextField
          label="Klucz"
          value={values.key}
          maxLength={6}
          className="font-mono uppercase"
          error={form.fieldErrors.key}
          hint="2–6 znaków, np. SZT. Bez polskich liter."
          onChange={(e) => {
            setKeyTouched(true);
            setValues((v) => ({ ...v, key: e.target.value.toUpperCase() }));
          }}
        />
        <TextAreaField
          label="Opis"
          optional
          value={values.description}
          error={form.fieldErrors.description}
          onChange={(e) => setValues((v) => ({ ...v, description: e.target.value }))}
        />
        <FormError message={form.formError} />
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Anuluj</Button>
          <Button type="submit" variant="primary" loading={pending}>
            Utwórz projekt
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function JoinProjectForm() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  return (
    <section aria-labelledby="join-heading" className="rounded-xl border border-line p-5">
      <h2 id="join-heading" className="font-medium">
        Masz kod zaproszenia?
      </h2>
      <p className="mt-1 text-sm text-ink-muted">Wpisz kod od właściciela projektu albo otwórz otrzymany link.</p>
      <form
        noValidate
        className="mt-4 flex flex-wrap items-start gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const normalized = code.trim().toUpperCase();
          if (!/^[A-Z2-9]{4}-?[A-Z2-9]{4}$/.test(normalized)) {
            setError("Kod ma postać XXXX-XXXX, np. K7QP-M2XD.");
            return;
          }
          const withDash = normalized.includes("-") ? normalized : `${normalized.slice(0, 4)}-${normalized.slice(4)}`;
          router.push(`/join/${withDash}`);
        }}
      >
        <TextField
          label="Kod zaproszenia"
          value={code}
          placeholder="XXXX-XXXX"
          className="font-mono uppercase"
          wrapperClassName="w-full max-w-60"
          error={error ?? undefined}
          onChange={(e) => {
            setCode(e.target.value);
            setError(null);
          }}
        />
        <Button type="submit" className="mt-[26px]">
          Dalej
        </Button>
      </form>
    </section>
  );
}
