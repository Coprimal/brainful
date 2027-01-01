import { addDays, isDay, monthStart } from "./day.ts";
import {
  type Picks,
  picksOf,
  puzzleOfDay,
  puzzleOfMonth,
  puzzleOfWeek,
  trio,
} from "./economy/daily.ts";
import type { Difficulty, LevelEntry } from "./level.ts";

// What the pages need to know of all published levels, without the list itself:
// the counts, the picks and a player's own levels. The Worker answers with it
// from its catalogue, the client works it out from the hand-made files alone.

/**
 * The day of the first public release: its own levels are never "new". Not
 * released yet, so nothing is; set the real date when the site goes public.
 */
export const LAUNCH = "9999-12-31";

/** Added after the launch and in the last 7 days, today included. */
export const isNew = (
  level: Pick<LevelEntry, "added">,
  today: string,
): boolean => level.added > LAUNCH && level.added > addDays(today, -7);

/** Type -> difficulty -> how many levels; no entry where there is none. */
export type Counts = Readonly<
  Record<string, Partial<Record<Difficulty, number>>>
>;

/** A day's four picks as entries; null while there is no level to pick. */
export type SitePicks = {
  daily: LevelEntry | null;
  trio: readonly LevelEntry[];
  week: LevelEntry | null;
  month: LevelEntry | null;
};

export type Site = {
  day: string;
  counts: Counts;
  /** Type -> how many of its levels are new on `day`, where there are some. */
  fresh: Readonly<Record<string, number>>;
  picks: SitePicks;
};

/** The past Puzzles of the Day of a month ("YYYY-MM"). */
export type MonthPicks = {
  month: string;
  /** The first day that can have a puzzle. */
  first: string;
  days: readonly { day: string; level: LevelEntry }[];
};

/** The levels a player asks for, and the picks of the days they played. */
export type Own = { levels: readonly LevelEntry[]; picks: Picks };

/** The level as it is sent: without `effort` and `guess`, which it may carry. */
export const entryOf = (level: LevelEntry): LevelEntry => ({
  id: level.id,
  type: level.type,
  no: level.no,
  difficulty: level.difficulty,
  added: level.added,
  ...(level.timeLimit === undefined ? {} : { timeLimit: level.timeLimit }),
});

const entryOrNull = (level: LevelEntry | null): LevelEntry | null =>
  level && entryOf(level);

export function siteOf(levels: readonly LevelEntry[], day: string): Site {
  const counts: Record<string, Partial<Record<Difficulty, number>>> = {};
  const fresh: Record<string, number> = {};
  for (const level of levels) {
    const { type, difficulty } = level;
    counts[type] ??= {};
    counts[type][difficulty] = (counts[type][difficulty] ?? 0) + 1;
    if (isNew(level, day)) fresh[type] = (fresh[type] ?? 0) + 1;
  }
  return {
    day,
    counts,
    fresh,
    picks: {
      daily: entryOrNull(puzzleOfDay(levels, day)),
      trio: trio(levels, day).map(entryOf),
      week: entryOrNull(puzzleOfWeek(levels, day)),
      month: entryOrNull(puzzleOfMonth(levels, day)),
    },
  };
}

const earliest = new WeakMap<readonly LevelEntry[], string>();

/** The earlier of `today` and the first `added`, looked for once per list. */
function firstDay(levels: readonly LevelEntry[], today: string): string {
  let first = earliest.get(levels);
  if (first === undefined) {
    for (const { added } of levels) {
      if (first === undefined || added < first) first = added;
    }
    if (first === undefined) return today;
    earliest.set(levels, first);
  }
  return first < today ? first : today;
}

/** `month`: "YYYY-MM"; one that cannot be shown gives the month of `today`. */
export function monthOf(
  levels: readonly LevelEntry[],
  month: string | undefined,
  today: string,
): MonthPicks {
  const first = firstDay(levels, today);
  const asked = `${month}-01`;
  const start =
    isDay(asked) && asked >= monthStart(first) && asked <= today
      ? asked
      : monthStart(today);
  const next = monthStart(addDays(start, 31));
  const days: { day: string; level: LevelEntry }[] = [];
  for (let day = start; day < next && day < today; day = addDays(day, 1)) {
    const level = day >= first ? puzzleOfDay(levels, day) : null;
    if (level) days.push({ day, level: entryOf(level) });
  }
  return { month: start.slice(0, 7), first, days };
}

/** `byId`: the levels by id. An id without a level there is left out. */
export function ownOf(
  byId: ReadonlyMap<string, LevelEntry>,
  levels: readonly LevelEntry[],
  ids: readonly string[],
  days: readonly string[],
  today: string,
): Own {
  return {
    levels: [...new Set(ids)].flatMap((id) => {
      const level = byId.get(id);
      return level ? entryOf(level) : [];
    }),
    picks: picksOf(
      levels,
      days.filter((day) => day <= today),
    ),
  };
}
