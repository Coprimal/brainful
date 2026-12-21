import {
  type BalanceData,
  check,
  EMPTY,
  markOther,
} from "../../../core/types/balance-sim.ts";
import { solve } from "../../../core/types/balance-solve.ts";

// The pure part of the balance board: cycling cells, the cells that break a
// rule, and the next hint. A grid is n strings of n chars, `0` (circle), `1`
// (square) or `.` (empty), the same shape the core verifier takes. No DOM,
// no i18n.

export type Grid = string[];
export type Pos = { r: number; c: number };

/** A tap's order: empty, circle, square, empty again. */
const CYCLE = [EMPTY, "0", "1"] as const;

const at = (g: Grid, r: number, c: number) => g[r]?.[c] ?? EMPTY;
const key = (r: number, c: number) => `${r},${c}`;

/** Whether cell (r, c) holds a given (locked) symbol. */
export function isGiven(data: BalanceData, r: number, c: number): boolean {
  return at(data.givens, r, c) !== EMPTY;
}

/** The symbol after `v` in the tap order (`dir` 1), or before it (-1). */
export function cycle(v: string, dir: 1 | -1 = 1): string {
  const i = Math.max(0, CYCLE.indexOf(v as (typeof CYCLE)[number]));
  return CYCLE[(i + dir + CYCLE.length) % CYCLE.length] as string;
}

/**
 * The grid with `v` (`0`, `1`, or `.` to clear) in cell (r, c). The same grid
 * object comes back when nothing changes: a given, the same symbol, a clear
 * on an empty cell or a cell off the board.
 */
export function setCell(
  data: BalanceData,
  grid: Grid,
  r: number,
  c: number,
  v: string,
): Grid {
  const { n } = data;
  if (r < 0 || c < 0 || r >= n || c >= n) return grid;
  if (isGiven(data, r, c) || at(grid, r, c) === v) return grid;
  return grid.map((row, i) =>
    i === r ? row.slice(0, c) + v + row.slice(c + 1) : row,
  );
}

/** Whether every cell holds a symbol: time to hand the grid to the verifier. */
export function full(grid: Grid): boolean {
  return grid.every((row) => !row.includes(EMPTY));
}

/** The cells of line `i`: row i (`row` true) or column i, as positions. */
const line = (n: number, i: number, row: boolean): Pos[] =>
  Array.from({ length: n }, (_, j) => (row ? { r: i, c: j } : { r: j, c: i }));

/** Indexes of the marks whose two cells are filled and break the mark. */
export function brokenMarks(data: BalanceData, grid: Grid): Set<number> {
  const out = new Set<number>();
  (data.marks ?? []).forEach((m, i) => {
    const [ox, oy] = markOther(m);
    const a = at(grid, m.y, m.x);
    const b = at(grid, oy, ox);
    if (a === EMPTY || b === EMPTY) return;
    if ((m.kind === "=") !== (a === b)) out.add(i);
  });
  return out;
}

/**
 * Keys "r,c" of every filled cell that breaks a rule: a run of three or more
 * alike in a line, a symbol over n/2 in its row or column (all its cells
 * there), a broken mark (both cells). Empty exactly when core `clash` finds
 * nothing.
 */
export function clashes(data: BalanceData, grid: Grid): Set<string> {
  const { n } = data;
  const out = new Set<string>();
  for (let i = 0; i < n; i++)
    for (const row of [true, false]) {
      const cells = line(n, i, row);
      const vals = cells.map((p) => at(grid, p.r, p.c));
      for (const v of ["0", "1"]) {
        if (vals.filter((x) => x === v).length <= n / 2) continue;
        cells.forEach((p, j) => {
          if (vals[j] === v) out.add(key(p.r, p.c));
        });
      }
      for (let j = 0; j + 2 < n; j++) {
        const v = vals[j];
        if (v === EMPTY || v !== vals[j + 1] || v !== vals[j + 2]) continue;
        for (const p of cells.slice(j, j + 3)) out.add(key(p.r, p.c));
      }
    }
  const marks = data.marks ?? [];
  for (const i of brokenMarks(data, grid)) {
    const m = marks[i];
    if (!m) continue;
    const [ox, oy] = markOther(m);
    out.add(key(m.y, m.x));
    out.add(key(oy, ox));
  }
  return out;
}

/** Whether `v` in empty cell (r, c) breaks no rule (any break it makes
 * includes the cell itself). */
function fits(data: BalanceData, grid: Grid, r: number, c: number, v: string) {
  return !clashes(data, setCell(data, grid, r, c, v)).has(key(r, c));
}

/** A submission's grid, only when the core rules accept it; else the givens. */
export function reviewGrid(data: BalanceData, submission: unknown): Grid {
  const g = (submission as { grid?: unknown } | null)?.grid;
  return check(data, g).ok ? (g as Grid) : data.givens;
}

// One solve per level data object (the hint button may be pressed many times).
const solutions = new WeakMap<BalanceData, Grid | null>();
function solution(data: BalanceData): Grid | undefined {
  if (!solutions.has(data)) solutions.set(data, solve(data));
  return solutions.get(data) ?? undefined;
}

export type Hint = Pos & { v: string };

/**
 * One hint: the first wrong symbol (row by row) gets the right one; with none
 * wrong, the first empty cell where only one symbol fits the rules (the most
 * deducible), else the first empty cell, gets its symbol. Null when solved
 * or unsolvable.
 */
export function nextHint(data: BalanceData, grid: Grid): Hint | null {
  const sol = solution(data);
  if (!sol) return null;
  let first: Hint | null = null;
  let forced: Hint | null = null;
  for (let r = 0; r < data.n; r++)
    for (let c = 0; c < data.n; c++) {
      const v = at(grid, r, c);
      const want = at(sol, r, c);
      if (v === want) continue;
      if (v !== EMPTY) return { r, c, v: want };
      first ??= { r, c, v: want };
      if (!forced) {
        const zero = fits(data, grid, r, c, "0");
        const one = fits(data, grid, r, c, "1");
        if (zero !== one) forced = { r, c, v: want };
      }
    }
  return forced ?? first;
}
