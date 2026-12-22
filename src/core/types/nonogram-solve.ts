import type { NonogramData } from "./nonogram-sim.ts";
import { check, EMPTY, FILLED, levelProblem } from "./nonogram-sim.ts";

// Whether a nonogram level's clues have exactly one solution (Pixel), for
// `levels:check` through the `unique` hook, and that solution for the
// client's hint; the level editor also asks for `another` one than the picture
// a player drew. Never on the request path: `verify` checks the rules only.
//
// Line by line first: for each row and column, which cells every placement
// of its runs (that fits the cells known so far) fills or leaves empty,
// until nothing changes. If cells are still open, it guesses the first one
// (filled, then empty) and goes on in both branches, so it finds a second
// solution when there is one.
//
// The budget counts work, not guesses: each line pass is charged the size of
// its tables (an upper bound on its loops) and each guess the copy of the
// board, so a hostile level stops after BUDGET units whatever its shape.

/** Each cell: -1 not known yet, 0 empty, 1 filled. */
type Cells = Int8Array;

/**
 * Work units before the search gives up ("unknown"). The shipped levels are
 * line-solvable and spend at most about 21,000 (the 15x15 one). Of 1,000
 * random 15x15 pictures, about 1.4% spend the whole budget, at about 0.2 s
 * each on a laptop: the worst case measured, and the bound for hostile data.
 */
const BUDGET = 50_000_000;

type Search = { found: Cells[]; spent: boolean };

/** What one `solveLine` on `n` cells with `k` runs costs at most. */
const lineCost = (n: number, k: number) => 2 * (k + 1) * (n + 2) + n * n;

/**
 * The line's cells after every placement of `clue`'s runs that fits the
 * known ones is tried: a cell all of them fill is 1, one none of them fill
 * is 0, else -1. Null when no placement fits.
 */
export function solveLine(
  line: readonly number[],
  clue: readonly number[],
): number[] | null {
  const n = line.length;
  const k = clue.length;
  // How many known empty cells come before cell i.
  const empties = [0];
  for (let i = 0; i < n; i++)
    empties.push((empties[i] as number) + (line[i] === 0 ? 1 : 0));
  const canRun = (i: number, len: number) =>
    i + len <= n && empties[i + len] === empties[i];
  const canGap = (i: number) => i >= n || line[i] !== 1;
  // ahead[j][i]: cells i… can hold runs j… (a run may start at i).
  const ahead = Array.from({ length: k + 1 }, () =>
    new Array<boolean>(n + 2).fill(false),
  );
  const last = ahead[k] as boolean[];
  last[n] = true;
  last[n + 1] = true;
  for (let i = n - 1; i >= 0; i--) {
    last[i] = line[i] !== 1 && (last[i + 1] as boolean);
  }
  for (let j = k - 1; j >= 0; j--) {
    const len = clue[j] as number;
    const row = ahead[j] as boolean[];
    const next = ahead[j + 1] as boolean[];
    for (let i = n - 1; i >= 0; i--) {
      row[i] =
        (line[i] !== 1 && (row[i + 1] as boolean)) ||
        (canRun(i, len) && canGap(i + len) && (next[i + len + 1] as boolean));
    }
  }
  if (!(ahead[0] as boolean[])[0]) return null;
  // Walk the placements from the left, marking what each can do.
  const fill = new Array<boolean>(n).fill(false);
  const clear = new Array<boolean>(n).fill(false);
  const behind = Array.from({ length: k + 1 }, () =>
    new Array<boolean>(n + 2).fill(false),
  );
  (behind[0] as boolean[])[0] = true;
  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= k; j++) {
      if (!(behind[j] as boolean[])[i] || i >= n) continue;
      if (line[i] !== 1 && (ahead[j] as boolean[])[i + 1]) {
        clear[i] = true;
        (behind[j] as boolean[])[i + 1] = true;
      }
      if (j === k) continue;
      const len = clue[j] as number;
      const end = i + len;
      if (
        canRun(i, len) &&
        canGap(end) &&
        (ahead[j + 1] as boolean[])[end + 1]
      ) {
        for (let c = i; c < end; c++) fill[c] = true;
        if (end < n) clear[end] = true;
        (behind[j + 1] as boolean[])[Math.min(end + 1, n + 1)] = true;
      }
    }
  }
  return fill.map((f, i) => (f && clear[i] ? -1 : f ? 1 : 0));
}

/**
 * Looks for up to `limit` solutions, all different. `spent` when the budget
 * ran out first (then `found` may be short of the real count).
 */
function search(d: NonogramData, limit: number, budget: number): Search {
  const { w, h } = d;
  const all = [...d.rows, ...d.cols];
  const lineCells = (k: number): number[] =>
    k < h
      ? Array.from({ length: w }, (_, x) => k * w + x)
      : Array.from({ length: h }, (_, y) => y * w + (k - h));
  const cellsOf = all.map((_, k) => lineCells(k));
  const costOf = all.map((clue, k) => lineCost(k < h ? w : h, clue.length));
  let work = 0;
  const found: Cells[] = [];
  const spent = () => work > budget;

  /**
   * Line solving from the `dirty` lines until nothing changes; false on a
   * contradiction or when the budget runs out.
   */
  const settle = (cells: Cells, dirty: Set<number>): boolean => {
    while (dirty.size > 0) {
      const line = dirty.values().next().value as number;
      dirty.delete(line);
      work += costOf[line] as number;
      if (spent()) return false;
      const idx = cellsOf[line] as number[];
      const next = solveLine(
        idx.map((i) => cells[i] as number),
        all[line] as number[],
      );
      if (next === null) return false;
      idx.forEach((i, j) => {
        if (next[j] === cells[i]) return;
        cells[i] = next[j] as number;
        dirty.add(line < h ? h + (i % w) : Math.floor(i / w));
      });
    }
    return true;
  };

  const go = (cells: Cells, dirty: Set<number>): void => {
    if (!settle(cells, dirty)) return;
    const open = cells.indexOf(-1);
    if (open < 0) {
      found.push(cells);
      return;
    }
    for (const v of [1, 0]) {
      if (found.length >= limit || spent()) return;
      work += cells.length;
      const guess = cells.slice();
      guess[open] = v;
      go(guess, new Set([Math.floor(open / w), h + (open % w)]));
    }
  };

  go(new Int8Array(w * h).fill(-1), new Set(all.map((_, k) => k)));
  return { found, spent: spent() };
}

/** A board's cells as rows of `#` (filled) and `.` (empty). */
function toGrid(d: NonogramData, cells: Cells): string[] {
  const grid: string[] = [];
  for (let y = 0; y < d.h; y++) {
    let row = "";
    for (let x = 0; x < d.w; x++)
      row += cells[y * d.w + x] === 1 ? FILLED : EMPTY;
    grid.push(row);
  }
  return grid;
}

/**
 * Count the solutions of a nonogram level, up to 2. Invalid data gives
 * "none" (it has no solution). A second solution found gives "multiple",
 * even if the budget ran out after it; otherwise a spent budget gives
 * "unknown". `budget` is a parameter only so tests can reach "unknown".
 */
export function unique(
  data: unknown,
  budget = BUDGET,
): "unique" | "none" | "multiple" | "unknown" {
  if (levelProblem(data) !== undefined) return "none";
  const { found, spent } = search(data as NonogramData, 2, budget);
  if (found.length > 1) return "multiple";
  if (spent) return "unknown";
  return found.length === 1 ? "unique" : "none";
}

/**
 * The first solution grid found (the only one of a unique level) as rows of
 * `#` and `.`, or null when there is none or the budget ran out first.
 */
export function solve(data: unknown, budget = BUDGET): string[] | null {
  if (levelProblem(data) !== undefined) return null;
  const d = data as NonogramData;
  const [first] = search(d, 1, budget).found;
  return first === undefined ? null : toGrid(d, first);
}

/**
 * The first solution found that is not `known` (a submission), even if the
 * budget ran out after it; "unique" when `known` is the only solution. A
 * `known` that is malformed or does not solve the clues differs from every
 * solution, so any one found is the answer. "unknown" when the budget ran out
 * first, and when there is no solution at all (invalid data too). Never
 * throws. `budget` is a parameter only so tests can reach "unknown".
 */
export function another(
  data: unknown,
  known: unknown,
  budget = BUDGET,
): "unique" | "unknown" | { submission: { grid: string[] } } {
  if (levelProblem(data) !== undefined) return "unknown";
  const d = data as NonogramData;
  const drawn = (known as { grid?: unknown } | null | undefined)?.grid;
  const picture = check(d, drawn).ok ? (drawn as string[]).join() : null;
  const { found, spent } = search(d, 2, budget);
  const other = found
    .map((cells) => toGrid(d, cells))
    .find((grid) => grid.join() !== picture);
  if (other) return { submission: { grid: other } };
  return found.length === 1 && !spent ? "unique" : "unknown";
}
