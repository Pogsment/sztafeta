"use client";

import { useState } from "react";
import { api, paths } from "@/client/api-client";
import { useFormErrors } from "@/client/use-form-errors";
import { useProject } from "@/components/project/project-store";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { FormError, TextAreaField, TextField } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { addDays, toDayKey } from "@/domain/dates";
import type { SprintDto } from "@/shared/dto";
import { createSprintSchema, updateSprintSchema } from "@/shared/schemas";

/** Creates a new sprint, or edits an existing one when `sprint` is given. */
export function SprintFormDialog({ open, onClose, sprint }: { open: boolean; onClose: () => void; sprint?: SprintDto }) {
  return (
    <Dialog open={open} onClose={onClose} title={sprint ? `Edytuj: ${sprint.name}` : "Nowy sprint"} description="Typowy sprint trwa 1–2 tygodnie.">
      {open ? <SprintForm sprint={sprint} onDone={onClose} /> : null}
    </Dialog>
  );
}

function SprintForm({ sprint, onDone }: { sprint?: SprintDto; onDone: () => void }) {
  const { project, sprints, mutate } = useProject();
  const toast = useToast();
  const form = useFormErrors();
  const [pending, setPending] = useState(false);
  const today = toDayKey(new Date());
  const lastEnd = sprints.map((s) => s.endDate).sort().at(-1);
  const defaultStart = lastEnd && lastEnd >= today ? addDays(lastEnd, 1) : today;
  const [values, setValues] = useState({
    name: sprint?.name ?? `Sprint ${sprints.length + 1}`,
    goal: sprint?.goal ?? "",
    startDate: sprint?.startDate ?? defaultStart,
    endDate: sprint?.endDate ?? addDays(defaultStart, 13),
  });

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={async (event) => {
        event.preventDefault();
        const input = form.validate(sprint ? updateSprintSchema : createSprintSchema, values);
        if (!input) return;
        setPending(true);
        try {
          await mutate(() =>
            sprint ? api.patch(paths.sprint(project.id, sprint.id), input) : api.post(paths.sprints(project.id), input),
          );
          toast.show(sprint ? "Zapisano sprint." : `Zaplanowano ${values.name}.`, "success");
          onDone();
        } catch (error) {
          form.handleApiError(error);
          setPending(false);
        }
      }}
    >
      <TextField label="Nazwa" value={values.name} autoFocus error={form.fieldErrors.name} onChange={(e) => setValues({ ...values, name: e.target.value })} />
      <TextAreaField
        label="Cel sprintu"
        optional
        rows={2}
        className="min-h-16"
        value={values.goal}
        error={form.fieldErrors.goal}
        placeholder="Co chcecie pokazać na koniec sprintu?"
        onChange={(e) => setValues({ ...values, goal: e.target.value })}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Początek"
          type="date"
          value={values.startDate}
          error={form.fieldErrors.startDate}
          onChange={(e) => setValues({ ...values, startDate: e.target.value })}
        />
        <TextField
          label="Koniec"
          type="date"
          value={values.endDate}
          min={values.startDate}
          error={form.fieldErrors.endDate}
          onChange={(e) => setValues({ ...values, endDate: e.target.value })}
        />
      </div>
      <FormError message={form.formError} />
      <div className="flex justify-end gap-2">
        <Button onClick={onDone}>Anuluj</Button>
        <Button type="submit" variant="primary" loading={pending}>
          {sprint ? "Zapisz" : "Zaplanuj sprint"}
        </Button>
      </div>
    </form>
  );
}
