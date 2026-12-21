import {
  boxOf,
  check,
  EMPTY,
  SIZE,
  type Sudoku6Data,
} from "../../../core/types/sudoku6-sim.ts";
import { solve } from "../../../core/types/sudoku6-solve.ts";

// The pure part of the sudoku6 board: setting cells, clashes, highlights and
// the next hint. A grid is 6 strings of 6 chars, `1`-`6` or `.` (empty), the
// same shape the core verifier takes. No DOM, no i18n.

export type Grid = string[];
export type Pos = { r: number; c: number };

const at = (g: Grid, r: number, c: number) => g[r]?.[c] ?? EMPTY;

/** Whether cell (r, c) holds a given (locked) digit. */
export function isGiven(data: Sudoku6Data, r: number, c: number): boolean {
  return at(data.givens, r, c) !== EMPTY;
}

/**
 * The grid with digit `d` (`1`-`6`, or `.` to erase) in cell (r, c). The same
 * grid object comes back when nothing changes: a given, the same digit, an
 * erase on an empty cell or a cell off the board.
 */
export function setCell(
  data: Sudoku6Data,
  grid: Grid,
  r: number,
  c: number,
  d: string,
): Grid {
  if (r < 0 || c < 0 || r >= SIZE || c >= SIZE) return grid;
  if (isGiven(data, r, c) || at(grid, r, c) === d) return grid;
  return grid.map((row, i) =>
    i === r ? row.slice(0, c) + d + row.slice(c + 1) : row,
  );
}

/** Whether every cell holds a digit: time to hand the grid to the verifier. */
export function full(grid: Grid): boolean {
  return grid.every((row) => !row.includes(EMPTY));
}

/** Whether two cells share a row, a column or a box (a cell is its own peer). */
export function peers(a: Pos, b: Pos): boolean {
  return a.r === b.r || a.c === b.c || boxOf(a.r, a.c) === boxOf(b.r, b.c);
}

/** Keys "r,c" of every filled cell that shares its digit with a peer. */
export function clashes(grid: Grid): Set<string> {
  const out = new Set<string>();
  for (let r = 0; r < SIZE; r++)
    for (let c = 0; c < SIZE; c++) {
      const d = at(grid, r, c);
      if (d === EMPTY) continue;
      for (let r2 = 0; r2 < SIZE; r2++)
        for (let c2 = 0; c2 < SIZE; c2++) {
          if ((r2 !== r || c2 !== c) && at(grid, r2, c2) === d)
            if (peers({ r, c }, { r: r2, c: c2 })) out.add(`${r},${c}`);
        }
    }
  return out;
}

/** Digits (as chars) no peer of empty cell (r, c) holds yet. */
export function candidates(grid: Grid, r: number, c: number): string[] {
  const out: string[] = [];
  for (let n = 1; n <= SIZE; n++) {
    const d = String(n);
    let free = true;
    for (let r2 = 0; r2 < SIZE && free; r2++)
      for (let c2 = 0; c2 < SIZE && free; c2++)
        if (at(grid, r2, c2) === d && peers({ r, c }, { r: r2, c: c2 }))
          free = false;
    if (free) out.push(d);
  }
  return out;
}

/** A submission's grid, only when the core rules accept it; else the givens. */
export function reviewGrid(data: Sudoku6Data, submission: unknown): Grid {
  const g = (submission as { grid?: unknown } | null)?.grid;
  return check(data, g).ok ? (g as Grid) : data.givens;
}

// One solve per level data object (the hint button may be pressed many times).
const solutions = new WeakMap<Sudoku6Data, Grid | null>();
function solution(data: Sudoku6Data): Grid | undefined {
  if (!solutions.has(data)) solutions.set(data, solve(data));
  return solutions.get(data) ?? undefined;
}

export type Hint = Pos & { d: string };

/**
 * One hint: the first wrong digit (row by row) gets the right one; with none
 * wrong, the empty cell with the fewest candidates (the most deducible; the
 * first one on a tie) gets its digit. Null when solved or unsolvable.
 */
export function nextHint(data: Sudoku6Data, grid: Grid): Hint | null {
  const sol = solution(data);
  if (!sol) return null;
  let best: Hint | null = null;
  let fewest = Number.POSITIVE_INFINITY;
  for (let r = 0; r < SIZE; r++)
    for (let c = 0; c < SIZE; c++) {
      const d = at(grid, r, c);
      const want = at(sol, r, c);
      if (d === want) continue;
      if (d !== EMPTY) return { r, c, d: want };
      const n = candidates(grid, r, c).length;
      if (n < fewest) {
        fewest = n;
        best = { r, c, d: want };
      }
    }
  return best;
}
