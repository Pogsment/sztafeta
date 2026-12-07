"use client";

import { useState } from "react";
import { api, errorMessage, paths } from "@/client/api-client";
import { useFormErrors } from "@/client/use-form-errors";
import { useProject } from "@/components/project/project-store";
import { PokerPanel } from "@/components/poker/poker-panel";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm";
import { Dialog } from "@/components/ui/dialog";
import { FormError, TextAreaField, TextField } from "@/components/ui/field";
import { PriorityBadge, TaskKey } from "@/components/ui/badges";
import { useToast } from "@/components/ui/toast";
import type { TaskDto } from "@/shared/dto";
import { STATUS_LABELS, formatDateTime } from "@/shared/labels";
import { updateTaskSchema, type UpdateTaskInput } from "@/shared/schemas";
import { CommentsSection } from "./comments-section";
import { AssigneeSelect, EstimateSelect, PrioritySelect, SprintSelect, StatusSelect, parseLabels } from "./task-fields";

/** Side sheet with everything about one task: fields, description, planning poker, comments. */
export function TaskDetailDialog() {
  const { tasks, openTaskNumber, closeTask } = useProject();
  const task = openTaskNumber === null ? undefined : tasks.find((t) => t.number === openTaskNumber);

  return (
    <Dialog
      open={openTaskNumber !== null}
      onClose={closeTask}
      title={task ? task.title : "Zadanie"}
      description={task ? `${task.key} · ${STATUS_LABELS[task.status]}` : undefined}
      placement="side"
      width="sm:max-w-2xl"
    >
      {task ? (
        <TaskDetail key={task.id} task={task} />
      ) : (
        <div className="py-10 text-center">
          <p className="text-sm text-ink-muted">Nie ma takiego zadania. Mogło zostać usunięte przez kogoś z zespołu.</p>
          <Button className="mt-4" onClick={closeTask}>
            Zamknij
          </Button>
        </div>
      )}
    </Dialog>
  );
}

function TaskDetail({ task }: { task: TaskDto }) {
  const { project, sprints, mutate, closeTask, memberName } = useProject();
  const toast = useToast();
  const confirm = useConfirm();
  const [savingField, setSavingField] = useState<string | null>(null);

  const save = async (field: string, changes: UpdateTaskInput) => {
    setSavingField(field);
    try {
      await mutate(() => api.patch(paths.task(project.id, task.id), changes));
    } catch (error) {
      toast.show(errorMessage(error), "error");
    } finally {
      setSavingField(null);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-2 text-[13px] text-ink-subtle">
        <TaskKey value={task.key} />
        <PriorityBadge priority={task.priority} />
        <span>
          {task.createdById ? `Autor: ${memberName(task.createdById)} · utworzono` : "Utworzono"} {formatDateTime(task.createdAt)}
        </span>
        {savingField ? <span role="status">Zapisywanie…</span> : null}
      </div>

      {/* Remount when someone else changes these fields, so the form shows fresh values. */}
      <TitleAndDescription key={`${task.title}|${task.description}`} task={task} />

      <section aria-label="Właściwości zadania" className="grid gap-4 sm:grid-cols-2">
        <StatusSelect value={task.status} disabled={savingField !== null} onChange={(v) => save("status", { status: v as TaskDto["status"] })} />
        <PrioritySelect
          value={task.priority}
          disabled={savingField !== null}
          onChange={(v) => save("priority", { priority: v as TaskDto["priority"] })}
        />
        <AssigneeSelect
          value={task.assigneeId ?? ""}
          members={project.members}
          disabled={savingField !== null}
          onChange={(v) => save("assigneeId", { assigneeId: v || null })}
        />
        <EstimateSelect
          value={task.estimate === null ? "" : String(task.estimate)}
          disabled={savingField !== null}
          onChange={(v) => save("estimate", { estimate: v ? Number(v) : null })}
        />
        <SprintSelect
          value={task.sprintId ?? ""}
          sprints={sprints}
          disabled={savingField !== null}
          onChange={(v) => save("sprintId", { sprintId: v || null })}
        />
        <LabelsEditor key={task.labels.join(",")} task={task} />
      </section>

      <PokerPanel task={task} />
      <CommentsSection task={task} />

      <section className="border-t border-line pt-5">
        <Button
          variant="danger"
          onClick={async () => {
            const ok = await confirm({
              title: `Usunąć zadanie ${task.key}?`,
              message: "Zadanie zniknie razem z komentarzami i historią estymacji. Tej operacji nie można cofnąć.",
              confirmLabel: "Usuń zadanie",
            });
            if (!ok) return;
            try {
              await mutate(() => api.delete(paths.task(project.id, task.id)));
              closeTask();
              toast.show(`Usunięto zadanie ${task.key}.`, "success");
            } catch (error) {
              toast.show(errorMessage(error), "error");
            }
          }}
        >
          Usuń zadanie
        </Button>
      </section>
    </div>
  );
}

function TitleAndDescription({ task }: { task: TaskDto }) {
  const { project, mutate } = useProject();
  const form = useFormErrors();
  const toast = useToast();
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description);
  const [pending, setPending] = useState(false);
  const dirty = title !== task.title || description !== task.description;

  return (
    <form
      noValidate
      className="flex flex-col gap-3"
      onSubmit={async (event) => {
        event.preventDefault();
        const input = form.validate(updateTaskSchema, { title, description });
        if (!input) return;
        setPending(true);
        try {
          await mutate(() => api.patch(paths.task(project.id, task.id), input));
          toast.show("Zapisano zmiany.", "success");
        } catch (error) {
          form.handleApiError(error);
        } finally {
          setPending(false);
        }
      }}
    >
      <TextField label="Tytuł" value={title} maxLength={200} error={form.fieldErrors.title} onChange={(e) => setTitle(e.target.value)} />
      <TextAreaField
        label="Opis"
        value={description}
        rows={5}
        error={form.fieldErrors.description}
        placeholder="Dodaj opis: co trzeba zrobić i po czym poznamy, że jest gotowe."
        onChange={(e) => setDescription(e.target.value)}
      />
      <FormError message={form.formError} />
      {dirty ? (
        <div className="flex gap-2">
          <Button type="submit" variant="primary" size="sm" loading={pending}>
            Zapisz zmiany
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setTitle(task.title);
              setDescription(task.description);
              form.clear();
            }}
          >
            Odrzuć
          </Button>
        </div>
      ) : null}
    </form>
  );
}

function LabelsEditor({ task }: { task: TaskDto }) {
  const { project, mutate } = useProject();
  const form = useFormErrors();
  const [text, setText] = useState(task.labels.join(", "));
  const [pending, setPending] = useState(false);
  const dirty = text.trim() !== task.labels.join(", ");

  return (
    <form
      noValidate
      className="flex flex-col gap-2"
      onSubmit={async (event) => {
        event.preventDefault();
        const input = form.validate(updateTaskSchema, { labels: parseLabels(text) });
        if (!input) return;
        setPending(true);
        try {
          await mutate(() => api.patch(paths.task(project.id, task.id), input));
        } catch (error) {
          form.handleApiError(error);
        } finally {
          setPending(false);
        }
      }}
    >
      <TextField
        label="Etykiety"
        value={text}
        error={form.fieldErrors.labels ?? form.formError ?? undefined}
        hint="Oddziel przecinkami"
        onChange={(e) => setText(e.target.value)}
      />
      {dirty ? (
        <Button type="submit" size="sm" loading={pending} className="self-start">
          Zapisz etykiety
        </Button>
      ) : null}
    </form>
  );
}
