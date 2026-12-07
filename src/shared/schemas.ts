import { z } from "zod";
import { POKER_DECK, STORY_POINTS, TASK_PRIORITIES, TASK_STATUSES } from "@/domain/model";
import { daysBetween } from "@/domain/dates";

/**
 * Request validation schemas. Used by the API route handlers (authoritative validation)
 * and by the client forms (instant inline feedback with the same Polish messages).
 * They also feed the OpenAPI document, so the spec cannot drift from the real validation.
 */

const email = z
  .string({ error: "Podaj adres e-mail." })
  .trim()
  .toLowerCase()
  .pipe(z.email("To nie wygląda na poprawny adres e-mail.").max(254, "Adres e-mail jest za długi."));

export const registerSchema = z.object({
  name: z
    .string({ error: "Podaj imię i nazwisko." })
    .trim()
    .min(2, "Imię i nazwisko musi mieć co najmniej 2 znaki.")
    .max(60, "Imię i nazwisko może mieć najwyżej 60 znaków."),
  email,
  password: z
    .string({ error: "Podaj hasło." })
    .min(8, "Hasło musi mieć co najmniej 8 znaków.")
    .max(128, "Hasło może mieć najwyżej 128 znaków."),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email,
  password: z.string({ error: "Podaj hasło." }).min(1, "Podaj hasło.").max(128, "Hasło jest za długie."),
});
export type LoginInput = z.infer<typeof loginSchema>;

const projectName = z
  .string({ error: "Podaj nazwę projektu." })
  .trim()
  .min(2, "Nazwa projektu musi mieć co najmniej 2 znaki.")
  .max(80, "Nazwa projektu może mieć najwyżej 80 znaków.");

const projectDescription = z.string().trim().max(500, "Opis może mieć najwyżej 500 znaków.");

export const createProjectSchema = z.object({
  name: projectName,
  key: z
    .string({ error: "Podaj klucz projektu." })
    .trim()
    .toUpperCase()
    .pipe(
      z
        .string()
        .regex(/^[A-Z][A-Z0-9]{1,5}$/, "Klucz to 2–6 znaków: wielkie litery bez polskich znaków i cyfry, zaczyna się od litery."),
    ),
  description: projectDescription.optional().default(""),
});
export type CreateProjectInput = z.input<typeof createProjectSchema>;

export const updateProjectSchema = z
  .object({ name: projectName, description: projectDescription })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Nie podano żadnych zmian.");
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;

const storyPoints = z
  .number({ error: "Wybierz wartość z talii." })
  .int()
  .refine((v) => (STORY_POINTS as readonly number[]).includes(v), "Estymacja musi być jedną z wartości: 1, 2, 3, 5, 8, 13, 21.");

const label = z.string().trim().min(1, "Etykieta nie może być pusta.").max(24, "Etykieta może mieć najwyżej 24 znaki.");

const taskFields = {
  title: z
    .string({ error: "Podaj tytuł zadania." })
    .trim()
    .min(1, "Podaj tytuł zadania.")
    .max(200, "Tytuł może mieć najwyżej 200 znaków."),
  description: z.string().max(5000, "Opis może mieć najwyżej 5000 znaków."),
  status: z.enum(TASK_STATUSES, "Nieznana kolumna."),
  priority: z.enum(TASK_PRIORITIES, "Nieznany priorytet."),
  estimate: storyPoints.nullable(),
  labels: z
    .array(label)
    .max(5, "Zadanie może mieć najwyżej 5 etykiet.")
    .transform((labels) => [...new Set(labels.map((l) => l.toLowerCase()))]),
  assigneeId: z.uuid("Nieprawidłowy identyfikator osoby.").nullable(),
  sprintId: z.uuid("Nieprawidłowy identyfikator sprintu.").nullable(),
};

export const createTaskSchema = z.object({
  title: taskFields.title,
  description: taskFields.description.optional().default(""),
  status: taskFields.status.optional().default("backlog"),
  priority: taskFields.priority.optional().default("medium"),
  estimate: taskFields.estimate.optional().default(null),
  labels: taskFields.labels.optional().default([]),
  assigneeId: taskFields.assigneeId.optional().default(null),
  sprintId: taskFields.sprintId.optional().default(null),
});
export type CreateTaskInput = z.input<typeof createTaskSchema>;

export const updateTaskSchema = z
  .object(taskFields)
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Nie podano żadnych zmian.");
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;

export const moveTaskSchema = z.object({
  status: taskFields.status,
  index: z.number().int().min(0, "Pozycja nie może być ujemna."),
});
export type MoveTaskInput = z.infer<typeof moveTaskSchema>;

export const createCommentSchema = z.object({
  body: z
    .string({ error: "Wpisz treść komentarza." })
    .trim()
    .min(1, "Wpisz treść komentarza.")
    .max(2000, "Komentarz może mieć najwyżej 2000 znaków."),
});
export type CreateCommentInput = z.infer<typeof createCommentSchema>;

const sprintDate = z.iso.date("Podaj datę w formacie RRRR-MM-DD.");
export const MAX_SPRINT_DAYS = 60;

const sprintBase = z.object({
  name: z
    .string({ error: "Podaj nazwę sprintu." })
    .trim()
    .min(1, "Podaj nazwę sprintu.")
    .max(60, "Nazwa sprintu może mieć najwyżej 60 znaków."),
  goal: z.string().trim().max(300, "Cel sprintu może mieć najwyżej 300 znaków."),
  startDate: sprintDate,
  endDate: sprintDate,
});

function validSprintRange(v: { startDate?: string; endDate?: string }): boolean {
  if (!v.startDate || !v.endDate) return true;
  const days = daysBetween(v.startDate, v.endDate);
  return days >= 0 && days <= MAX_SPRINT_DAYS;
}
const sprintRangeError = {
  message: `Data końca musi być taka sama lub późniejsza niż data początku, a sprint może trwać najwyżej ${MAX_SPRINT_DAYS} dni.`,
  path: ["endDate"],
};

export const createSprintSchema = sprintBase
  .extend({ goal: sprintBase.shape.goal.optional().default("") })
  .refine(validSprintRange, sprintRangeError);
export type CreateSprintInput = z.input<typeof createSprintSchema>;

export const updateSprintSchema = sprintBase
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Nie podano żadnych zmian.")
  .refine(validSprintRange, sprintRangeError);
export type UpdateSprintInput = z.infer<typeof updateSprintSchema>;

export const pokerVoteSchema = z.object({
  value: z.enum(POKER_DECK, "Wybierz kartę z talii."),
});
export type PokerVoteInput = z.infer<typeof pokerVoteSchema>;

export const acceptEstimateSchema = z.object({ estimate: storyPoints });
export type AcceptEstimateInput = z.infer<typeof acceptEstimateSchema>;

export const uuidParam = z.uuid();
