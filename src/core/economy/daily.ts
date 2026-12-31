import { addDays, monthStart, weekStart } from "../day.ts";
import type { Difficulty, LevelEntry } from "../level.ts";
import { typePrice } from "./rules.ts";

// The daily, weekly and monthly picks: the same for everyone, worked out from
// the date alone. A pick only looks at levels added before its period starts,
// so publishing a level never changes a pick already made. No pick is of a puzzle
// type that has to be bought, and none is super hard: they are for everyone.

type Pickable = Pick<LevelEntry, "id" | "type" | "difficulty" | "added">;

/** Day -> the ids of the levels solved that day. */
export type DaySolves = Readonly<Record<string, readonly string[]>>;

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

/**
 * What a period starting on `start` picks from: the levels added before it.
 * While there are none, the first batch ever added (by `day`).
 */
function poolFor<T extends Pickable>(
  levels: readonly T[],
  start: string,
  day: string,
  difficulty?: Difficulty,
): T[] {
  const all = byId(levels).filter(
    (l) =>
      (difficulty === undefined || l.difficulty === difficulty) &&
      l.difficulty !== "superhard" &&
      typePrice(l.type) === undefined,
  );
  const before = all.filter((l) => l.added < start);
  if (before.length > 0) return before;
  const first = all
    .map((l) => l.added)
    .filter((added) => added <= day)
    .sort()[0];
  return all.filter((l) => l.added === first);
}

export const puzzleOfDay = <T extends Pickable>(
  levels: readonly T[],
  day: string,
): T | null => pick(poolFor(levels, day, day), random(`day:${day}`));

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
  return pick(poolFor(levels, start, day, "hard"), random(`week:${start}`));
}

/** A hard level for the month that `day` is in. */
export function puzzleOfMonth<T extends Pickable>(
  levels: readonly T[],
  day: string,
): T | null {
  const start = monthStart(day);
  return pick(poolFor(levels, start, day, "hard"), random(`month:${start}`));
}

/**
 * The day's easy, medium and hard levels, of different types as far as the
 * levels allow. Fewer than three while a difficulty has no level yet.
 */
export function trio<T extends Pickable>(
  levels: readonly T[],
  day: string,
): T[] {
  const next = random(`trio:${day}`);
  const pools = (["easy", "medium", "hard"] as const)
    .map((d) => poolFor(levels, day, day, d))
    .filter((pool) => pool.length > 0);
  const types = pools.map((pool) => {
    const left = [...new Set(pool.map((l) => l.type))].sort();
    const mixed: string[] = [];
    while (left.length > 0) {
      mixed.push(...left.splice(Math.floor(next() * left.length), 1));
    }
    return mixed;
  });
  // The first choice of one type per pool with the most different types.
  let best: string[] = [];
  const visit = (chosen: string[]) => {
    const most = new Set(best).size;
    if (best.length > 0 && most === pools.length) return;
    if (chosen.length === pools.length) {
      if (new Set(chosen).size > most) best = chosen;
      return;
    }
    for (const type of types[chosen.length]) visit([...chosen, type]);
  };
  visit([]);
  return pools.flatMap(
    (pool, i) =>
      pick(
        pool.filter((l) => l.type === best[i]),
        next,
      ) ?? [],
  );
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
