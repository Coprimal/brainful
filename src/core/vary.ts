import { canonical } from "./canonical.ts";
import { random } from "./economy/daily.ts";
import type { Level, Ranked } from "./level.ts";
import type { Cell } from "./rect.ts";

// Variants for the test: the same puzzle turned and relabelled, so that a
// level played before does not look like itself. A type takes part by
// exporting an `exam`. No zod, and never an import of the registry: the
// type files import this one.

/** bit 0: transpose first, bit 1: flip x, bit 2: flip y */
export type Turn = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
export const TURNS: readonly Turn[] = [0, 1, 2, 3, 4, 5, 6, 7];

export type Shuffled = <T>(list: readonly T[]) => T[];

export type Exam = {
  /** The test's time limit in seconds. */
  seconds: readonly [easy: number, medium: number, hard: number];
  /**
   * The first answer handed in is final, also a wrong one: for rounds of
   * questions, whose board says how many are right and so could be guessed.
   */
  once?: true;
  /** The turns this level allows; all 8 without it. */
  turns?(data: unknown): readonly Turn[];
  /** What the player sees, as text; only where the data does not say it. */
  look?(data: unknown): string;
  vary(data: unknown, turn: Turn, shuffled: Shuffled): unknown;
};

/** Two cells side by side: (x, y) and the one right of it or below it. */
export type Edge = Cell & { side: "r" | "d" };

/** The width and height of a w x h board after the turn. */
export const turnSize = (
  w: number,
  h: number,
  turn: Turn,
): [w: number, h: number] => (turn & 1 ? [h, w] : [w, h]);

/** Whether the turn reflects the board: left and right change places. */
export const mirrors = (turn: Turn): boolean =>
  ((turn ^ (turn >> 1) ^ (turn >> 2)) & 1) === 1;

/** Where a cell of a w x h board goes. */
export function turnCell(c: Cell, w: number, h: number, turn: Turn): Cell {
  const [x, y] = turn & 1 ? [c.y, c.x] : [c.x, c.y];
  const [W, H] = turnSize(w, h, turn);
  return { x: turn & 2 ? W - 1 - x : x, y: turn & 4 ? H - 1 - y : y };
}

/** A board given as rows of cells, turned. */
export function turnGrid<T>(rows: readonly (readonly T[])[], turn: Turn) {
  const w = rows[0]?.length ?? 0;
  const h = rows.length;
  const [W, H] = turnSize(w, h, turn);
  const out = Array.from({ length: H }, () => new Array<T>(W));
  for (const [y, row] of rows.entries())
    for (const [x, v] of row.entries()) {
      const to = turnCell({ x, y }, w, h, turn);
      out[to.y][to.x] = v;
    }
  return out;
}

/** The same for a board with a string per row. */
export const turnRows = (rows: readonly string[], turn: Turn): string[] =>
  turnGrid(
    rows.map((row) => [...row]),
    turn,
  ).map((row) => row.join(""));

/**
 * Where an edge of a w x h board goes, its other fields kept. `swapped`: the
 * cell that was the left or upper one is now the right or lower one.
 */
export function turnEdge<E extends Edge>(
  e: E,
  w: number,
  h: number,
  turn: Turn,
): { edge: E; swapped: boolean } {
  const a = turnCell(e, w, h, turn);
  const other =
    e.side === "r" ? { x: e.x + 1, y: e.y } : { x: e.x, y: e.y + 1 };
  const b = turnCell(other, w, h, turn);
  const swapped = b.x < a.x || b.y < a.y;
  const side = a.y === b.y ? "r" : "d";
  return { edge: { ...e, ...(swapped ? b : a), side }, swapped };
}

/** Changes each character of a text in `from` to its partner in `to`. */
export function relabel(from: readonly string[], to: readonly string[]) {
  const names = new Map(from.map((c, i) => [c, to[i]]));
  return (text: string): string =>
    [...text].map((c) => names.get(c) ?? c).join("");
}

/** A fair shuffle (Fisher-Yates) that draws from `next`. */
export const shuffler =
  (next: () => number): Shuffled =>
  (list) => {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };

const isObject = (v: unknown): v is object =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** The data with every list of objects in one fixed order, as texts. */
function settled(v: unknown): unknown {
  if (Array.isArray(v)) {
    const list = v.map(settled);
    return v.every(isObject) ? list.map(canonical).sort() : list;
  }
  if (!isObject(v)) return v;
  return Object.fromEntries(
    Object.entries(v).map(([key, value]) => [key, settled(value)]),
  );
}

/**
 * What the player sees of a board, as text: two boards look the same when it
 * is equal. The order of a list of objects cannot be seen, that of any other
 * list can.
 */
export const lookOf = (exam: Exam, data: unknown): string =>
  exam.look ? exam.look(data) : canonical(settled(data));

/** The first variant, of a fixed row of them, with another look. */
function otherLook(exam: Exam, level: Level): { data: unknown } | null {
  const own = lookOf(exam, level.data);
  for (let i = 0; i < 8; i++)
    for (const turn of exam.turns?.(level.data) ?? TURNS) {
      const shuffled = shuffler(random(`varies:${i}`));
      const data = exam.vary(level.data, turn, shuffled);
      if (lookOf(exam, data) !== own) return { data };
    }
  return null;
}

/** Whether the level has another look; without one it stays out of tests. */
export const varies = (exam: Exam, level: Level): boolean =>
  otherLook(exam, level) !== null;

/**
 * The level with another look, the same one for the same seed. Only a level
 * that has none (see `varies`) comes back as it is.
 */
export function variantOf(exam: Exam, level: Level, seed: string): Level {
  const own = lookOf(exam, level.data);
  const turns = exam.turns?.(level.data) ?? TURNS;
  const next = random(seed);
  const shuffled = shuffler(next);
  for (let i = 0; i < 50; i++) {
    const turn = turns[Math.floor(next() * turns.length)];
    const data = exam.vary(level.data, turn, shuffled);
    if (lookOf(exam, data) !== own) return { ...level, data };
  }
  return { ...level, ...otherLook(exam, level) };
}

/** The test's time limit for the level, in seconds. */
export function limitOf(
  exam: Exam,
  level: Level & { difficulty: Ranked },
): number {
  const [easy, medium, hard] = exam.seconds;
  return { easy, medium, hard }[level.difficulty];
}
