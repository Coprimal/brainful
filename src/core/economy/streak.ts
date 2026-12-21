import { addDays, isDay } from "../day.ts";
import type { LedgerEntry } from "./ledger.ts";
import { MAX_FREEZES } from "./rules.ts";

export type Streak = {
  /** Days in a row with a solve, up to today (or yesterday: see `atRisk`). */
  current: number;
  best: number;
  /** Missed days a freeze covered. They keep a streak, they do not add to it. */
  frozenDays: string[];
  /** Freezes left. */
  freezes: number;
  /** Nothing solved yet today: the streak ends tonight without a freeze. */
  atRisk: boolean;
};

/** The days a ledger's freezes were bought on. */
export const freezeDays = (ledger: readonly LedgerEntry[]): string[] =>
  ledger.filter((e) => e.reason === "freeze").map((e) => e.day);

/**
 * The streak, replayed day by day. A missed day uses up a freeze bought before
 * it, when there is a streak to keep; without one the streak starts over.
 * `bought` holds one day per freeze.
 */
export function streakOf(
  solveDays: Iterable<string>,
  bought: readonly string[],
  today: string,
): Streak {
  const days = [...solveDays].filter((d) => isDay(d) && d <= today).sort();
  const solved = new Set(days);
  const waiting = bought.filter((d) => d <= today).sort();
  const streak: Streak = {
    current: 0,
    best: 0,
    frozenDays: [],
    freezes: 0,
    atRisk: false,
  };
  /** Takes in the freezes bought before `day`. */
  const collect = (day: string) => {
    while (waiting.length > 0 && waiting[0] < day) {
      waiting.shift();
      streak.freezes = Math.min(MAX_FREEZES, streak.freezes + 1);
    }
  };
  let day = days[0] ?? today;
  for (; day <= today; day = addDays(day, 1)) {
    collect(day);
    if (solved.has(day)) {
      streak.current++;
      streak.best = Math.max(streak.best, streak.current);
    } else if (day === today) {
      streak.atRisk = streak.current > 0;
    } else if (streak.current > 0 && streak.freezes > 0) {
      streak.freezes--;
      streak.frozenDays.push(day);
    } else {
      streak.current = 0;
      // On to the next solve, however far away it is.
      const at = day;
      day = addDays(days.find((d) => d > at) ?? today, -1);
    }
  }
  collect(day); // bought today: held already, though it covers only later days
  return streak;
}
