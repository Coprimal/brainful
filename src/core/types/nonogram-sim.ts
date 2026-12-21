import type { VerifyResult } from "./common.ts";

// The nonogram rules without zod (Pixel): the level guard, a line's runs and
// the check, for both `nonogram.ts` (after its schema parse) and the client's
// nonogram view, whose lazy chunk must not carry zod. So "the view shows
// every clue done" and "verify accepts it" are the same function, `matches`.
//
// A level is a `w` × `h` grid (x→, y↓) with a clue for each row (top to
// bottom) and each column (left to right): the lengths of its runs of
// filled cells, in order, each run at least one empty cell from the next.
// An empty line's clue is `[]` (the view shows it as "0"). A solution is
// any grid whose every line matches its clue, not only the picture the
// level was drawn from.

export const MIN_SIZE = 2;
export const MAX_SIZE = 15;

export const FILLED = "#";
export const EMPTY = ".";

/** A level's `data` once it has passed `nonogram.ts`'s schema. */
export type NonogramData = {
  w: number;
  h: number;
  rows: number[][];
  cols: number[][];
};

/** The lengths of the runs of filled cells in a line, in order. */
export function runs(line: readonly boolean[]): number[] {
  const found: number[] = [];
  let run = 0;
  for (const on of line) {
    if (on) run++;
    else if (run > 0) {
      found.push(run);
      run = 0;
    }
  }
  if (run > 0) found.push(run);
  return found;
}

/** Whether a line's filled cells give exactly `clue`. */
export function matches(line: readonly boolean[], clue: readonly number[]) {
  const got = runs(line);
  return got.length === clue.length && got.every((r, k) => r === clue[k]);
}

/**
 * Each line's cells as filled or not: the h rows (top to bottom), then the
 * w columns (left to right). `filled` is row-major.
 */
export function lines(
  w: number,
  h: number,
  filled: readonly boolean[],
): boolean[][] {
  const all: boolean[][] = [];
  for (let y = 0; y < h; y++) all.push(filled.slice(y * w, y * w + w));
  for (let x = 0; x < w; x++) {
    all.push(Array.from({ length: h }, (_, y) => filled[y * w + x] as boolean));
  }
  return all;
}

/** Each line's clue, in `lines`' order: the rows, then the columns. */
export const clues = (d: NonogramData): number[][] => [...d.rows, ...d.cols];

/** Whether each line (in `lines`' order) matches its clue. */
export function linesDone(d: NonogramData, filled: readonly boolean[]) {
  const all = clues(d);
  return lines(d.w, d.h, filled).map((line, k) =>
    matches(line, all[k] as number[]),
  );
}

const isInt = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;

const isClues = (v: unknown, count: number): v is number[][] =>
  Array.isArray(v) &&
  v.length === count &&
  v.every((c) => Array.isArray(c) && c.every((r) => isInt(r, 1, MAX_SIZE)));

/** The cells a clue needs: its runs and one gap between each two. */
const span = (clue: readonly number[]) =>
  clue.reduce((s, r) => s + r, 0) + Math.max(0, clue.length - 1);

const total = (all: readonly number[][]) =>
  all.reduce((s, c) => s + c.reduce((t, r) => t + r, 0), 0);

/**
 * Why `data` is not a playable level, or undefined when it is: `w` and `h`
 * MIN_SIZE–MAX_SIZE (`size`); `h` row clues and `w` column clues
 * (`clue-count`); each clue a list of whole runs from 1 to MAX_SIZE, `[]`
 * for an empty line (`bad-clue`); each clue's runs and gaps fit its line
 * (`too-long`); the rows and the columns fill as many cells
 * (`unequal-totals`); at least one cell to fill (`blank`). Cheap: it runs at
 * every verify. Whether the clues have a solution is not checked here:
 * `nonogram-solve.ts`'s `unique` hook decides it for `levels:check`. Never
 * throws.
 */
export function levelProblem(data: unknown): string | undefined {
  if (typeof data !== "object" || data === null) return "not-an-object";
  const { w, h, rows, cols } = data as Record<string, unknown>;
  if (!isInt(w, MIN_SIZE, MAX_SIZE) || !isInt(h, MIN_SIZE, MAX_SIZE)) {
    return "size";
  }
  if (
    !Array.isArray(rows) ||
    rows.length !== h ||
    !Array.isArray(cols) ||
    cols.length !== w
  ) {
    return "clue-count";
  }
  if (!isClues(rows, h) || !isClues(cols, w)) return "bad-clue";
  if (rows.some((c) => span(c) > w) || cols.some((c) => span(c) > h)) {
    return "too-long";
  }
  if (total(rows) !== total(cols)) return "unequal-totals";
  if (total(rows) === 0) return "blank";
  return undefined;
}

/** The level's data, or null (see `levelProblem`). */
export const readLevel = (data: unknown): NonogramData | null =>
  levelProblem(data) === undefined ? (data as NonogramData) : null;

/** A grid's cells as filled or not, row-major. */
export const filledOf = (grid: readonly string[]): boolean[] =>
  [...grid.join("")].map((c) => c === FILLED);

/**
 * `verify` after parsing: `grid` is h rows of w characters, each `#`
 * (filled) or `.` (empty), else `invalid-submission`; every row and every
 * column matches its clue, else `clue-mismatch`. Never throws, even on a
 * grid that is not a list.
 */
export function check(d: NonogramData, grid: unknown): VerifyResult {
  const { w, h } = d;
  const shaped =
    Array.isArray(grid) &&
    grid.length === h &&
    grid.every(
      (r) => typeof r === "string" && r.length === w && /^[#.]+$/.test(r),
    );
  if (!shaped) return { ok: false, reason: "invalid-submission" };
  return linesDone(d, filledOf(grid as string[])).every(Boolean)
    ? { ok: true }
    : { ok: false, reason: "clue-mismatch" };
}
