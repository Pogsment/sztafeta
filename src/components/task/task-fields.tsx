"use client";

import { STORY_POINTS, TASK_PRIORITIES, TASK_STATUSES } from "@/domain/model";
import { SelectField } from "@/components/ui/field";
import type { MemberDto, SprintDto } from "@/shared/dto";
import { PRIORITY_LABELS, STATUS_LABELS } from "@/shared/labels";

/** Shared select fields used by the "new task" form and the task details panel. */

export function parseLabels(text: string): string[] {
  return text
    .split(",")
    .map((l) => l.trim())
    .filter(Boolean);
}

export function StatusSelect(props: { value: string; onChange: (value: string) => void; error?: string; disabled?: boolean }) {
  return (
    <SelectField label="Kolumna" value={props.value} error={props.error} disabled={props.disabled} onChange={(e) => props.onChange(e.target.value)}>
      {TASK_STATUSES.map((status) => (
        <option key={status} value={status}>
          {STATUS_LABELS[status]}
        </option>
      ))}
    </SelectField>
  );
}

export function PrioritySelect(props: { value: string; onChange: (value: string) => void; error?: string; disabled?: boolean }) {
  return (
    <SelectField label="Priorytet" value={props.value} error={props.error} disabled={props.disabled} onChange={(e) => props.onChange(e.target.value)}>
      {TASK_PRIORITIES.map((priority) => (
        <option key={priority} value={priority}>
          {PRIORITY_LABELS[priority]}
        </option>
      ))}
    </SelectField>
  );
}

export function EstimateSelect(props: { value: string; onChange: (value: string) => void; error?: string; disabled?: boolean }) {
  return (
    <SelectField
      label="Estymacja (punkty)"
      value={props.value}
      error={props.error}
      disabled={props.disabled}
      onChange={(e) => props.onChange(e.target.value)}
    >
      <option value="">Bez estymacji</option>
      {STORY_POINTS.map((points) => (
        <option key={points} value={String(points)}>
          {points}
        </option>
      ))}
    </SelectField>
  );
}

export function AssigneeSelect(props: {
  value: string;
  members: MemberDto[];
  onChange: (value: string) => void;
  error?: string;
  disabled?: boolean;
}) {
  return (
    <SelectField label="Osoba" value={props.value} error={props.error} disabled={props.disabled} onChange={(e) => props.onChange(e.target.value)}>
      <option value="">Nieprzypisane</option>
      {props.members.map((member) => (
        <option key={member.userId} value={member.userId}>
          {member.name}
        </option>
      ))}
    </SelectField>
  );
}

export function SprintSelect(props: {
  value: string;
  sprints: SprintDto[];
  onChange: (value: string) => void;
  error?: string;
  disabled?: boolean;
  label?: string;
}) {
  const open = props.sprints.filter((s) => s.status !== "closed" || s.id === props.value);
  return (
    <SelectField
      label={props.label ?? "Sprint"}
      value={props.value}
      error={props.error}
      disabled={props.disabled}
      onChange={(e) => props.onChange(e.target.value)}
    >
      <option value="">Bez sprintu (backlog produktu)</option>
      {open.map((sprint) => (
        <option key={sprint.id} value={sprint.id} disabled={sprint.status === "closed"}>
          {sprint.name}
          {sprint.status === "active" ? " (aktywny)" : sprint.status === "closed" ? " (zamknięty)" : ""}
        </option>
      ))}
    </SelectField>
  );
}
