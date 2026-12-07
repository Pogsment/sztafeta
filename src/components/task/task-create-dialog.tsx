"use client";

import { useState } from "react";
import { api, paths } from "@/client/api-client";
import { useFormErrors } from "@/client/use-form-errors";
import { useProject, type CreateTaskDefaults } from "@/components/project/project-store";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { FormError, TextAreaField, TextField } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import type { TaskStatus } from "@/domain/model";
import type { TaskDto } from "@/shared/dto";
import { createTaskSchema } from "@/shared/schemas";
import { AssigneeSelect, EstimateSelect, PrioritySelect, SprintSelect, StatusSelect, parseLabels } from "./task-fields";

export function TaskCreateDialog() {
  const { createDefaults, closeCreateTask } = useProject();
  return (
    <Dialog open={createDefaults !== null} onClose={closeCreateTask} title="Nowe zadanie" width="max-w-xl">
      {/* Remounted on every open, so the form always starts fresh with the right defaults. */}
      {createDefaults ? <TaskCreateForm key={JSON.stringify(createDefaults)} defaults={createDefaults} /> : null}
    </Dialog>
  );
}

function TaskCreateForm({ defaults }: { defaults: CreateTaskDefaults }) {
  const { project, sprints, closeCreateTask, mutate } = useProject();
  const toast = useToast();
  const form = useFormErrors();
  const status: TaskStatus = defaults.status ?? "todo";
  const defaultSprint = defaults.sprintId !== undefined ? defaults.sprintId : status !== "backlog" ? (project.activeSprint?.id ?? null) : null;
  const [values, setValues] = useState({
    title: "",
    description: "",
    status: status as string,
    priority: "medium",
    estimate: "",
    assigneeId: "",
    sprintId: defaultSprint ?? "",
    labels: "",
  });
  const [pending, setPending] = useState(false);
  const set = (field: keyof typeof values) => (value: string) => setValues((v) => ({ ...v, [field]: value }));

  const toInput = () => ({
    title: values.title,
    description: values.description,
    status: values.status,
    priority: values.priority,
    estimate: values.estimate ? Number(values.estimate) : null,
    assigneeId: values.assigneeId || null,
    sprintId: values.sprintId || null,
    labels: parseLabels(values.labels),
  });

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={async (event) => {
        event.preventDefault();
        const input = form.validate(createTaskSchema, toInput());
        if (!input) return;
        setPending(true);
        try {
          const { task } = await mutate(() => api.post<{ task: TaskDto }>(paths.tasks(project.id), input));
          closeCreateTask();
          toast.show(`Dodano zadanie ${task.key}.`, "success");
        } catch (error) {
          form.handleApiError(error);
          setPending(false);
        }
      }}
    >
      <TextField
        label="Tytuł"
        value={values.title}
        autoFocus
        maxLength={200}
        error={form.fieldErrors.title}
        placeholder="Np. Formularz rezerwacji sali"
        onChange={(e) => set("title")(e.target.value)}
      />
      <TextAreaField
        label="Opis"
        optional
        value={values.description}
        error={form.fieldErrors.description}
        placeholder="Co trzeba zrobić i po czym poznamy, że jest gotowe?"
        onChange={(e) => set("description")(e.target.value)}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <StatusSelect value={values.status} onChange={set("status")} error={form.fieldErrors.status} />
        <PrioritySelect value={values.priority} onChange={set("priority")} error={form.fieldErrors.priority} />
        <AssigneeSelect value={values.assigneeId} members={project.members} onChange={set("assigneeId")} error={form.fieldErrors.assigneeId} />
        <EstimateSelect value={values.estimate} onChange={set("estimate")} error={form.fieldErrors.estimate} />
        <SprintSelect value={values.sprintId} sprints={sprints} onChange={set("sprintId")} error={form.fieldErrors.sprintId} />
        <TextField
          label="Etykiety"
          optional
          value={values.labels}
          error={form.fieldErrors.labels}
          hint="Oddziel przecinkami, np. frontend, testy"
          onChange={(e) => set("labels")(e.target.value)}
        />
      </div>
      <FormError message={form.formError} />
      <div className="flex justify-end gap-2">
        <Button onClick={closeCreateTask}>Anuluj</Button>
        <Button type="submit" variant="primary" loading={pending}>
          Dodaj zadanie
        </Button>
      </div>
    </form>
  );
}
