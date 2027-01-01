import { isDay, utcDay } from "../day.ts";
import type { LevelEntry } from "../level.ts";
import {
  type DaySolves,
  type Picks,
  puzzleOfDay,
  trioComplete,
} from "./daily.ts";
import {
  dailyEarn,
  type LedgerEntry,
  solveEarn,
  streakEarn,
  trioEarn,
} from "./ledger.ts";
import { NO_HINT_STARS, STREAK_GOALS } from "./rules.ts";
import { earnFor } from "./stars.ts";
import { freezeDays, streakOf } from "./streak.ts";

/** `daySolves` with a solve of `levelId` on `day`; a repeat changes nothing. */
export function withSolve(
  daySolves: DaySolves,
  day: string,
  levelId: string,
): DaySolves {
  const done = daySolves[day] ?? [];
  if (done.includes(levelId)) return daySolves;
  return { ...daySolves, [day]: [...done, levelId] };
}

/**
 * Every ledger row one verified solve adds, for the guest store and the server
 * alike. The state is the player's before this solve.
 */
export function solveEntries(
  solve: {
    level: LevelEntry;
    at: number;
    hinted: boolean;
    /**
     * Opened from the archive: the past day it was the puzzle of. Untrusted,
     * but that the player owns the archive is for the caller to check.
     */
    dailyDay?: string;
  },
  state: {
    /** All levels; with `picks`, those in `daySolves` and this one do. */
    levels: readonly LevelEntry[];
    /**
     * The picks of the day of `at` and of `dailyDay`, when `levels` is not the
     * whole list: a day that is not in it has none. Without it they are worked
     * out.
     */
    picks?: Picks;
    daySolves: DaySolves;
    ledger: readonly LedgerEntry[];
    /** Whether this level was solved before. */
    solved: boolean;
  },
): LedgerEntry[] {
  const { level, at, hinted, dailyDay } = solve;
  const { levels, picks, ledger } = state;
  const today = utcDay(at);
  const has = new Set(ledger.map((e) => e.id));
  const out: LedgerEntry[] = [];

  // The day seeds the pick, so a made-up one could be tried until it fits.
  const isDailyOf = (day: string) =>
    isDay(day) &&
    day <= today &&
    (picks ? picks[day]?.daily : puzzleOfDay(levels, day)?.id) === level.id;
  const daily = [today, dailyDay ?? today].find(isDailyOf);
  const stars = earnFor({
    difficulty: level.difficulty,
    hinted,
    isDaily: daily !== undefined,
    firstSolve: !state.solved && !has.has(`earn:${level.id}`),
  });
  if (stars.solve > 0) out.push(solveEarn(level.id, stars.solve, at));
  if (daily !== undefined && stars.daily > 0) {
    out.push(dailyEarn(level.id, daily, stars.daily, at));
  }

  // These two count any solve, practice included.
  const daySolves = withSolve(state.daySolves, today, level.id);
  const hasTrio = () => {
    if (!picks) return trioComplete(daySolves, levels, today);
    const three = picks[today]?.trio ?? [];
    return (
      three.length === 3 && three.every((id) => daySolves[today].includes(id))
    );
  };
  if (!has.has(`trio:${today}`) && hasTrio()) {
    out.push(trioEarn(at));
  }
  // The best one, as the badges: a goal that is new here, or a guest's days
  // taken into an account, still pays for a streak that has ended.
  const { best } = streakOf(Object.keys(daySolves), freezeDays(ledger), today);
  for (const days of STREAK_GOALS) {
    if (best >= days && !has.has(`streak:${days}`)) {
      out.push(streakEarn(days, at));
    }
  }
  return out;
}

/** What a solve earned, by kind; all 0 for a practice solve that completes nothing. */
export type Earned = {
  base: number;
  noHint: number;
  daily: number;
  trio: number;
  streak: number;
};

/** The parts of the rows `solveEntries` gave for one solve. */
export function earnedOf(
  rows: readonly LedgerEntry[],
  hinted: boolean,
): Earned {
  const sum = (reason: LedgerEntry["reason"]) =>
    rows.reduce((n, e) => (e.reason === reason ? n + e.amount : n), 0);
  const solve = sum("solve");
  const noHint = solve > 0 && !hinted ? NO_HINT_STARS : 0;
  return {
    base: solve - noHint,
    noHint,
    daily: sum("daily"),
    trio: sum("trio"),
    streak: sum("streak"),
  };
}
