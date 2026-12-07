/**
 * Calendar-day helpers. Dates are handled as ISO strings ("YYYY-MM-DD") so that day arithmetic
 * never depends on the server's local time zone.
 */

export const APP_TIME_ZONE = "Europe/Warsaw";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Calendar day of an instant in the given time zone, e.g. 2026-12-07T23:30Z -> "2026-12-08" in Warsaw. */
export function toDayKey(instant: Date, timeZone: string = APP_TIME_ZONE): string {
  // en-CA formats dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(instant);
}

export function addDays(day: string, amount: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

/** Whole days from `from` to `to` (negative if `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  const ms = Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}

/** Inclusive list of days from `start` to `end`. */
export function eachDay(start: string, end: string): string[] {
  const count = daysBetween(start, end);
  if (count < 0) return [];
  return Array.from({ length: count + 1 }, (_, i) => addDays(start, i));
}
