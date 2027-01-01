import { addDays, isDay, monthStart, weekStart } from "../day.ts";
import type { Difficulty, LevelEntry, Ranked } from "../level.ts";
import { TYPE_PRICES, typePrice } from "./rules.ts";

// The daily, weekly and monthly picks: the same for everyone, worked out from
// the date alone. A pick only looks at levels added before its period starts,
// so publishing a level never changes a pick already made. No pick is of a puzzle
// type that has to be bought, and none is super hard: they are for everyone.

type Pickable = Pick<LevelEntry, "id" | "type" | "difficulty" | "added">;

/** Day -> the ids of the levels solved that day. */
export type DaySolves = Readonly<Record<string, readonly string[]>>;

/** The ids of a day's four picks; null while there is no level to pick. */
export type DayPicks = {
  daily: string | null;
  trio: readonly string[];
  week: string | null;
  month: string | null;
};

/** Day -> its picks. */
export type Picks = Readonly<Record<string, DayPicks>>;

/** Random numbers in [0, 1) that depend only on `seed` (FNV-1a, mulberry32). */
export function random(seed: string): () => number {
  let s = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    s = Math.imul(s ^ seed.charCodeAt(i), 0x01000193);
  }
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

const pick = <T>(pool: readonly T[], next: () => number): T | null =>
  pool[Math.floor(next() * pool.length)] ?? null;

const sorted = new WeakMap<readonly Pickable[], readonly Pickable[]>();

/** The levels by id, sorted once per list: badges ask for many days. */
function byId<T extends Pickable>(levels: readonly T[]): readonly T[] {
  let list = sorted.get(levels) as readonly T[] | undefined;
  if (!list) {
    list = [...levels].sort((a, b) => (a.id < b.id ? -1 : 1));
    sorted.set(levels, list);
  }
  return list;
}

/** Levels by id, and for each the place of its `added` in the index's `days`. */
type Dated<T> = { levels: T[]; at: number[] };

/** The levels a pick may be of: of one difficulty, or of all three. */
type Band<T> = Dated<T> & {
  /** The day of its first batch: the smallest `at`. */
  first: number;
  /** By type, in the order of the names. */
  types: ReadonlyMap<string, Dated<T> & { first: number }>;
  /**
   * In row `b`, column `d`: how many levels of the first `b` blocks of `BLOCK`
   * levels were added on the first `d` days.
   */
  counts: Uint32Array;
  /** The length of a row: the number of days + 1. */
  width: number;
};

type Index<T> = {
  /** The types with a price when it was made. */
  priced: string;
  /** Every `added`, once each, in order. */
  days: readonly string[];
  bands: Readonly<Record<Ranked | "all", Band<T>>>;
};

const BLOCK = 128;

function bandOf<T extends Pickable>(
  levels: T[],
  days: ReadonlyMap<string, number>,
): Band<T> {
  const width = days.size + 1;
  const counts = new Uint32Array(
    (Math.ceil(levels.length / BLOCK) + 1) * width,
  );
  const at: number[] = [];
  const types = new Map<string, Dated<T> & { first: number }>();
  for (const [i, level] of levels.entries()) {
    const day = days.get(level.added) as number;
    at.push(day);
    counts[(Math.floor(i / BLOCK) + 1) * width + day + 1]++;
    let type = types.get(level.type);
    if (!type) {
      type = { levels: [], at: [], first: day };
      types.set(level.type, type);
    }
    type.levels.push(level);
    type.at.push(day);
    type.first = Math.min(type.first, day);
  }
  // From the levels of one block on one day to those of all up to there.
  for (let i = width; i < counts.length; i += width) {
    for (let d = 1, row = 0; d < width; d++) {
      row += counts[i + d];
      counts[i + d] = counts[i + d - width] + row;
    }
  }
  return {
    levels,
    at,
    first: Math.min(...[...types.values()].map((type) => type.first)),
    types: new Map([...types].sort(([a], [b]) => (a < b ? -1 : 1))),
    counts,
    width,
  };
}

const indexes = new WeakMap<readonly Pickable[], Index<Pickable>>();

/** What the picks need to know of a list, worked out once per list. */
function indexOf<T extends Pickable>(levels: readonly T[]): Index<T> {
  const priced = Object.keys(TYPE_PRICES).join(" ");
  const old = indexes.get(levels) as Index<T> | undefined;
  if (old?.priced === priced) return old;
  const all = byId(levels).filter(
    (l) => l.difficulty !== "superhard" && typePrice(l.type) === undefined,
  );
  const days = [...new Set(all.map((l) => l.added))].sort();
  const places = new Map(days.map((day, i) => [day, i]));
  const band = (difficulty: Ranked) =>
    bandOf(
      all.filter((l) => l.difficulty === difficulty),
      places,
    );
  const index: Index<T> = {
    priced,
    days,
    bands: {
      all: bandOf(all, places),
      easy: band("easy"),
      medium: band("medium"),
      hard: band("hard"),
    },
  };
  indexes.set(levels, index);
  return index;
}

/** The levels of a band added on the first `until` days of the index. */
type Pool<T> = { band: Band<T>; until: number; size: number };

/**
 * What a period starting on `start` picks from: the levels added before it.
 * While there are none, the first batch ever added (by `day`).
 */
function poolFor<T extends Pickable>(
  { days, bands }: Index<T>,
  start: string,
  day: string,
  difficulty: Ranked | "all",
): Pool<T> {
  const band = bands[difficulty];
  const pool = (until: number): Pool<T> => ({
    band,
    until,
    size: band.counts[band.counts.length - band.width + until],
  });
  let until = 0;
  for (let end = days.length; until < end; ) {
    const mid = (until + end) >> 1;
    if (days[mid] < start) until = mid + 1;
    else end = mid;
  }
  const before = pool(until);
  if (before.size > 0) return before;
  // No level of the band is older than its first batch.
  return days[band.first] <= day ? pool(band.first + 1) : pool(0);
}

/** `pick` from a pool, without a pass over its band. */
function pickFrom<T extends Pickable>(
  { band, until, size }: Pool<T>,
  next: () => number,
): T | null {
  if (size === 0) return null;
  const { levels, at, counts, width } = band;
  const n = Math.floor(next() * size);
  let row = until; // of the block the level is in
  while (counts[row + width] <= n) row += width;
  let left = n - counts[row]; // levels of the pool to pass in that block
  let i = ((row - until) / width) * BLOCK;
  while (at[i] >= until || left-- > 0) i++;
  return levels[i];
}

export const puzzleOfDay = <T extends Pickable>(
  levels: readonly T[],
  day: string,
): T | null =>
  pickFrom(poolFor(indexOf(levels), day, day, "all"), random(`day:${day}`));

/** How many looks (`--today-1` and on) the Puzzle of the Day's card has. */
const LOOKS = 7;

/** A week's looks, Monday to Sunday: all of them, in a random order. */
function weekLooks(start: string): number[] {
  const next = random(`look:${start}`);
  const left = Array.from({ length: LOOKS }, (_, i) => i + 1);
  const mixed: number[] = [];
  while (left.length > 0) {
    mixed.push(...left.splice(Math.floor(next() * left.length), 1));
  }
  return mixed;
}

/** The look of the day's card, 1 to 7: never the same two days in a row. */
export function lookOfDay(day: string): number {
  const start = weekStart(day);
  const looks = weekLooks(start);
  // Monday would repeat Sunday: it trades with Tuesday (Sunday never moves).
  if (looks[0] === weekLooks(addDays(start, -7)).at(-1)) {
    [looks[0], looks[1]] = [looks[1], looks[0]];
  }
  return looks[(new Date(day).getUTCDay() + 6) % 7];
}

/** A hard level for the week (UTC, from Monday) that `day` is in. */
export function puzzleOfWeek<T extends Pickable>(
  levels: readonly T[],
  day: string,
): T | null {
  const start = weekStart(day);
  const pool = poolFor(indexOf(levels), start, day, "hard");
  return pickFrom(pool, random(`week:${start}`));
}

/** A hard level for the month that `day` is in. */
export function puzzleOfMonth<T extends Pickable>(
  levels: readonly T[],
  day: string,
): T | null {
  const start = monthStart(day);
  const pool = poolFor(indexOf(levels), start, day, "hard");
  return pickFrom(pool, random(`month:${start}`));
}

/**
 * The day's easy, medium and hard levels, of different types as far as the
 * levels allow. Fewer than three while a difficulty has no level yet.
 */
export function trio<T extends Pickable>(
  levels: readonly T[],
  day: string,
): T[] {
  const index = indexOf(levels);
  const next = random(`trio:${day}`);
  const pools = (["easy", "medium", "hard"] as const)
    .map((d) => poolFor(index, day, day, d))
    .filter((pool) => pool.size > 0);
  const types = pools.map(({ band, until }) => {
    const left: string[] = [];
    for (const [type, { first }] of band.types) {
      if (first < until) left.push(type);
    }
    const mixed: string[] = [];
    while (left.length > 0) {
      mixed.push(...left.splice(Math.floor(next() * left.length), 1));
    }
    return mixed;
  });
  // The first choice of one type per pool with the most different types.
  let best: string[] = [];
  let most = 0;
  /** Whether the search is over: no choice can have more types. */
  const visit = (chosen: string[]): boolean => {
    if (chosen.length < pools.length) {
      return types[chosen.length].some((type) => visit([...chosen, type]));
    }
    const different = new Set(chosen).size;
    if (different > most) {
      best = chosen;
      most = different;
    }
    return most === pools.length;
  };
  visit([]);
  return pools.flatMap(({ band, until }, i) => {
    const type = band.types.get(best[i]);
    const open = type?.levels.filter((_, n) => type.at[n] < until) ?? [];
    return pick(open, next) ?? [];
  });
}

/** The four picks of each of `days`; a day that is not a real one is left out. */
export function picksOf(
  levels: readonly Pickable[],
  days: Iterable<string>,
): Picks {
  const picks: Record<string, DayPicks> = {};
  for (const day of days) {
    if (!isDay(day)) continue;
    picks[day] = {
      daily: puzzleOfDay(levels, day)?.id ?? null,
      trio: trio(levels, day).map((l) => l.id),
      week: puzzleOfWeek(levels, day)?.id ?? null,
      month: puzzleOfMonth(levels, day)?.id ?? null,
    };
  }
  return picks;
}

/** Whether all three of the day's trio were solved on that day. */
export function trioComplete(
  daySolves: DaySolves,
  levels: readonly Pickable[],
  day: string,
): boolean {
  const done = daySolves[day] ?? [];
  if (done.length < 3) return false;
  const three = trio(levels, day);
  return three.length === 3 && three.every((l) => done.includes(l.id));
}

/** Any level not solved yet; null when none is left. */
export function randomUnsolved<T extends Pickable>(
  levels: readonly T[],
  solved: ReadonlySet<string>,
  seed: string,
  difficulty?: Difficulty,
): T | null {
  const pool = byId(levels).filter(
    (l) =>
      !solved.has(l.id) &&
      (difficulty === undefined || l.difficulty === difficulty),
  );
  return pick(pool, random(`random:${seed}`));
}
