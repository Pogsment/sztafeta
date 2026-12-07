/**
 * Core domain vocabulary shared by the server, the client and the tests.
 * Pure TypeScript: no framework or database imports.
 */

export const TASK_STATUSES = ["backlog", "todo", "in_progress", "done"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_PRIORITIES = ["low", "medium", "high"] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const PROJECT_ROLES = ["owner", "member"] as const;
export type ProjectRole = (typeof PROJECT_ROLES)[number];

export const SPRINT_STATUSES = ["planned", "active", "closed"] as const;
export type SprintStatus = (typeof SPRINT_STATUSES)[number];

export const POKER_ROUND_STATUSES = ["voting", "revealed", "accepted", "cancelled"] as const;
export type PokerRoundStatus = (typeof POKER_ROUND_STATUSES)[number];

/** Planning poker deck. "?" means "I can't estimate this yet". */
export const POKER_DECK = ["1", "2", "3", "5", "8", "13", "21", "?"] as const;
export type PokerCard = (typeof POKER_DECK)[number];

/** Story point values a task estimate may take (the numeric cards of the deck). */
export const STORY_POINTS = [1, 2, 3, 5, 8, 13, 21] as const;
export type StoryPoints = (typeof STORY_POINTS)[number];

export function isStoryPoints(value: number): value is StoryPoints {
  return (STORY_POINTS as readonly number[]).includes(value);
}

/** Builds the human-facing task key, e.g. ("SZT", 14) -> "SZT-14". */
export function formatTaskKey(projectKey: string, taskNumber: number): string {
  return `${projectKey}-${taskNumber}`;
}

/**
 * Suggests a project key from its name: initials of up to three words, or the first three
 * letters of a single word, uppercased and stripped of diacritics. "Sztafeta" -> "SZT".
 */
export function suggestProjectKey(name: string): string {
  const words = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ł/g, "l")
    .replace(/Ł/g, "L")
    .toUpperCase()
    .split(/[^A-Z0-9]+/)
    .filter(Boolean);
  if (words.length === 0) return "PRJ";
  const key = words.length === 1 ? words[0]!.slice(0, 3) : words.slice(0, 4).map((w) => w[0]).join("");
  return key.length >= 2 ? key : `${key}X`.slice(0, 2);
}
