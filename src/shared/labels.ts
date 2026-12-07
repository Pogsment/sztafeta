import type { PokerRoundStatus, ProjectRole, SprintStatus, TaskPriority, TaskStatus } from "@/domain/model";

/** Polish UI labels for domain values. */

export const STATUS_LABELS: Record<TaskStatus, string> = {
  backlog: "Backlog",
  todo: "Do zrobienia",
  in_progress: "W toku",
  done: "Gotowe",
};

export const PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: "Niski",
  medium: "Średni",
  high: "Wysoki",
};

export const ROLE_LABELS: Record<ProjectRole, string> = {
  owner: "Właściciel",
  member: "Członek",
};

export const SPRINT_STATUS_LABELS: Record<SprintStatus, string> = {
  planned: "Zaplanowany",
  active: "Aktywny",
  closed: "Zamknięty",
};

export const POKER_STATUS_LABELS: Record<PokerRoundStatus, string> = {
  voting: "Głosowanie",
  revealed: "Karty odkryte",
  accepted: "Zatwierdzona",
  cancelled: "Przerwana",
};

const dateFormatter = new Intl.DateTimeFormat("pl-PL", { day: "numeric", month: "short", timeZone: "Europe/Warsaw" });
const dateTimeFormatter = new Intl.DateTimeFormat("pl-PL", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Warsaw",
});

/** "2026-12-07" -> "7 gru" */
export function formatDay(day: string): string {
  return dateFormatter.format(new Date(`${day}T12:00:00Z`));
}

export function formatDateTime(iso: string): string {
  return dateTimeFormatter.format(new Date(iso));
}

export function formatSprintRange(startDate: string, endDate: string): string {
  return `${formatDay(startDate)} – ${formatDay(endDate)}`;
}

/** Polish plural forms: 1 zadanie, 2 zadania, 5 zadań. */
export function plural(count: number, one: string, few: string, many: string): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (count === 1) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}
