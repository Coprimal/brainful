// Days are UTC days for everyone, as "YYYY-MM-DD" strings, which sort by date.

const DAY_MS = 86_400_000;

export const utcDay = (ms: number): string =>
  new Date(ms).toISOString().slice(0, 10);

/** Whether `s` is a real day, written exactly as "YYYY-MM-DD". */
export function isDay(s: string): boolean {
  const ms = /^\d{4}-\d{2}-\d{2}$/.test(s) ? Date.parse(s) : Number.NaN;
  return !Number.isNaN(ms) && utcDay(ms) === s;
}

export const addDays = (day: string, n: number): string =>
  utcDay(Date.parse(day) + n * DAY_MS);

/** The Monday of the day's week. */
export function weekStart(day: string): string {
  const sinceMonday = (new Date(day).getUTCDay() + 6) % 7;
  return addDays(day, -sinceMonday);
}

export const monthStart = (day: string): string => `${day.slice(0, 7)}-01`;
