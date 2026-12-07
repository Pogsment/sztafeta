"use client";

import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { api, errorMessage, paths } from "@/client/api-client";
import { useFormErrors } from "@/client/use-form-errors";
import { can, decideMemberRemoval } from "@/domain/permissions";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm";
import { FormError, TextAreaField, TextField } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { ROLE_LABELS } from "@/shared/labels";
import { updateProjectSchema } from "@/shared/schemas";
import { useProject } from "./project-store";

const noop = () => () => {};

export function SettingsView() {
  const { project } = useProject();
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-6 sm:px-6">
      <h1 className="text-xl font-semibold tracking-tight">Zespół i ustawienia</h1>
      <InviteSection />
      <MembersSection />
      {/* Remount with fresh values when someone else renames the project. */}
      <DetailsSection key={`${project.name}|${project.description}`} />
      <DangerSection />
    </div>
  );
}

function Card({ title, description, children, id }: { title: string; description?: string; children: React.ReactNode; id: string }) {
  return (
    <section aria-labelledby={id} className="rounded-xl border border-line bg-surface">
      <div className="border-b border-line px-5 py-4">
        <h2 id={id} className="text-base font-semibold">
          {title}
        </h2>
        {description ? <p className="mt-0.5 text-sm text-ink-muted">{description}</p> : null}
      </div>
      <div className="px-5 py-4">{children}</div>
    </section>
  );
}

function InviteSection() {
  const { project, mutate } = useProject();
  const toast = useToast();
  const confirm = useConfirm();
  // The origin is only known in the browser; render a relative link on the server.
  const origin = useSyncExternalStore(noop, () => window.location.origin, () => "");
  const link = `${origin}/join/${project.inviteCode}`;
  const isOwner = can(project.role, "invite.regenerate");

  return (
    <Card id="invite" title="Zaproś do zespołu" description="Wyślij link osobom z zespołu. Po zalogowaniu dołączą jako członkowie projektu.">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <code className="min-w-0 flex-1 truncate rounded-md border border-line-strong bg-surface-muted px-3 py-2 font-mono text-[13px]" data-testid="invite-link">
            {link}
          </code>
          <Button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(link);
                toast.show("Skopiowano link zaproszenia.", "success");
              } catch {
                toast.show("Nie udało się skopiować. Zaznacz link i skopiuj go ręcznie.", "error");
              }
            }}
          >
            Kopiuj link
          </Button>
        </div>
        <p className="text-[13px] text-ink-subtle">
          Kod zaproszenia: <span className="font-mono text-ink-muted">{project.inviteCode}</span>
        </p>
        {isOwner ? (
          <Button
            size="sm"
            variant="ghost"
            className="self-start"
            onClick={async () => {
              const ok = await confirm({
                title: "Wygenerować nowy link?",
                message: "Obecny link i kod przestaną działać. Osoby, które już dołączyły, zostaną w projekcie.",
                confirmLabel: "Wygeneruj nowy",
                tone: "primary",
              });
              if (!ok) return;
              try {
                await mutate(() => api.post(paths.invite(project.id)));
                toast.show("Gotowe – działa już tylko nowy link.", "success");
              } catch (error) {
                toast.show(errorMessage(error), "error");
              }
            }}
          >
            Wygeneruj nowy link
          </Button>
        ) : null}
      </div>
    </Card>
  );
}

function MembersSection() {
  const { project, currentUser, mutate } = useProject();
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const me = { userId: currentUser.id, role: project.role };

  return (
    <Card id="members" title="Członkowie" description={`Osób w projekcie: ${project.members.length}`}>
      <ul className="-my-2 divide-y divide-line">
        {project.members.map((member) => {
          const self = member.userId === currentUser.id;
          const decision = decideMemberRemoval(me, { userId: member.userId, role: member.role });
          return (
            <li key={member.userId} className="flex flex-wrap items-center gap-3 py-3">
              <Avatar name={member.name} size={32} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">
                  {member.name}
                  {self ? <span className="ml-1 font-normal text-ink-subtle">(Ty)</span> : null}
                </p>
                <p className="truncate text-[13px] text-ink-subtle">{member.email}</p>
              </div>
              <span className="text-[13px] text-ink-muted">{ROLE_LABELS[member.role]}</span>
              {decision.allowed ? (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={async () => {
                    const ok = await confirm(
                      self
                        ? {
                            title: "Opuścić projekt?",
                            message: "Stracisz dostęp do tablicy. Wrócisz tylko z nowym zaproszeniem.",
                            confirmLabel: "Opuść projekt",
                          }
                        : {
                            title: `Usunąć ${member.name} z projektu?`,
                            message: "Ta osoba straci dostęp do projektu, a jej zadania zostaną nieprzypisane.",
                            confirmLabel: "Usuń z projektu",
                          },
                    );
                    if (!ok) return;
                    try {
                      if (self) {
                        await api.delete(paths.member(project.id, member.userId));
                        router.push("/projects");
                        router.refresh();
                      } else {
                        await mutate(() => api.delete(paths.member(project.id, member.userId)));
                        toast.show(`Usunięto ${member.name} z projektu.`, "success");
                      }
                    } catch (error) {
                      toast.show(errorMessage(error), "error");
                    }
                  }}
                >
                  {self ? "Opuść projekt" : "Usuń"}
                </Button>
              ) : null}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function DetailsSection() {
  const { project, mutate } = useProject();
  const toast = useToast();
  const form = useFormErrors();
  const editable = can(project.role, "project.update");
  const [values, setValues] = useState({ name: project.name, description: project.description });
  const [pending, setPending] = useState(false);
  const dirty = values.name !== project.name || values.description !== project.description;

  return (
    <Card
      id="details"
      title="Projekt"
      description={editable ? "Nazwa i opis są widoczne dla całego zespołu." : "Nazwę i opis może zmienić właściciel projektu."}
    >
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={async (event) => {
          event.preventDefault();
          const input = form.validate(updateProjectSchema, values);
          if (!input) return;
          setPending(true);
          try {
            await mutate(() => api.patch(paths.project(project.id), input));
            toast.show("Zapisano zmiany projektu.", "success");
          } catch (error) {
            form.handleApiError(error);
          } finally {
            setPending(false);
          }
        }}
      >
        <TextField
          label="Nazwa"
          value={values.name}
          disabled={!editable}
          error={form.fieldErrors.name}
          onChange={(e) => setValues({ ...values, name: e.target.value })}
        />
        <TextField label="Klucz" value={project.key} disabled hint="Klucza nie można zmienić – jest częścią numerów zadań." className="font-mono" />
        <TextAreaField
          label="Opis"
          value={values.description}
          disabled={!editable}
          error={form.fieldErrors.description}
          onChange={(e) => setValues({ ...values, description: e.target.value })}
        />
        <FormError message={form.formError} />
        {editable ? (
          <Button type="submit" variant="primary" loading={pending} disabled={!dirty} className="self-start">
            Zapisz zmiany
          </Button>
        ) : null}
      </form>
    </Card>
  );
}

function DangerSection() {
  const { project } = useProject();
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  if (!can(project.role, "project.delete")) return null;

  return (
    <Card id="danger" title="Usuwanie projektu" description="Usuwa projekt dla wszystkich: zadania, sprinty, komentarze i estymacje.">
      <Button
        variant="danger"
        onClick={async () => {
          const ok = await confirm({
            title: `Usunąć projekt „${project.name}”?`,
            message: "Wszystkie dane projektu zostaną trwale usunięte dla całego zespołu. Tej operacji nie można cofnąć.",
            confirmLabel: "Usuń projekt na zawsze",
          });
          if (!ok) return;
          try {
            await api.delete(paths.project(project.id));
            toast.show("Projekt usunięty.", "success");
            router.push("/projects");
            router.refresh();
          } catch (error) {
            toast.show(errorMessage(error), "error");
          }
        }}
      >
        Usuń projekt
      </Button>
    </Card>
  );
}
