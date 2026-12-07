import { APP_TIME_ZONE, eachDay, toDayKey } from "./dates";

/**
 * Sprint burndown calculation.
 *
 * For every day of the sprint the chart shows the story points still remaining at the end of
 * that day, next to an ideal line falling linearly from the total to zero.
 *
 * Simplification (deliberate): the scope is the set of tasks currently assigned to the sprint.
 * A task counts as burned on the day it was moved to "done" (`completedAt`); moving it back out
 * of "done" clears `completedAt`, so it counts as remaining again. Unestimated tasks count as 0.
 */

export interface BurndownTask {
  estimate: number | null;
  completedAt: Date | null;
}

export interface BurndownInput {
  startDate: string;
  endDate: string;
  /** "Today" as a calendar day; days after it have no actual value yet. */
  today: string;
  tasks: readonly BurndownTask[];
  timeZone?: string;
}

export interface BurndownPoint {
  date: string;
  ideal: number;
  /** Remaining points at the end of the day; null for days that have not happened yet. */
  remaining: number | null;
}

export interface Burndown {
  totalPoints: number;
  completedPoints: number;
  remainingPoints: number;
  points: BurndownPoint[];
}

export function computeBurndown(input: BurndownInput): Burndown {
  const timeZone = input.timeZone ?? APP_TIME_ZONE;
  const days = eachDay(input.startDate, input.endDate);
  const totalPoints = input.tasks.reduce((sum, task) => sum + (task.estimate ?? 0), 0);

  // Points burned per calendar day. Work completed before the sprint started counts on day one.
  const burnedByDay = new Map<string, number>();
  for (const task of input.tasks) {
    if (!task.completedAt || !task.estimate) continue;
    const day = maxDay(toDayKey(task.completedAt, timeZone), input.startDate);
    burnedByDay.set(day, (burnedByDay.get(day) ?? 0) + task.estimate);
  }

  const lastIndex = Math.max(days.length - 1, 1);
  let burned = 0;
  const points = days.map((date, i) => {
    burned += burnedByDay.get(date) ?? 0;
    return {
      date,
      ideal: round1(totalPoints * (1 - i / lastIndex)),
      remaining: date <= input.today ? totalPoints - burned : null,
    };
  });

  const completedPoints = input.tasks.reduce((sum, task) => sum + (task.completedAt ? (task.estimate ?? 0) : 0), 0);
  return { totalPoints, completedPoints, remainingPoints: totalPoints - completedPoints, points };
}

function maxDay(a: string, b: string): string {
  return a > b ? a : b;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}
