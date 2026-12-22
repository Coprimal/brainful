import {
  boxOf,
  check,
  type Sudoku6Data,
} from "../../../core/types/sudoku6-sim.ts";
import { solve } from "../../../core/types/sudoku6-solve.ts";
import {
  candidates,
  type Grid,
  type Hint,
  hintToward,
  type Pos,
  repeats,
} from "../../board/digits.ts";

// The pure part of the sudoku6 board: what counts as a clash here, and the
// next hint. Writing digits is shared (board/digits.ts). No DOM, no i18n.

/** Whether two cells share a row, a column or a box (a cell is its own peer). */
export function peers(a: Pos, b: Pos): boolean {
  return a.r === b.r || a.c === b.c || boxOf(a.r, a.c) === boxOf(b.r, b.c);
}

/** Keys "r,c" of every filled cell that shares its digit with a peer. */
export const clashes = (grid: Grid): Set<string> => repeats(grid, peers);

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

/** One hint (hintToward). Null when solved or unsolvable. */
export function nextHint(data: Sudoku6Data, grid: Grid): Hint | null {
  const sol = solution(data);
  if (!sol) return null;
  return hintToward(sol, grid, (at) => candidates(grid, at, peers).length);
}
