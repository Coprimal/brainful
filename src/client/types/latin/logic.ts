import {
  broken,
  check,
  type LatinData,
  type Sign,
  signCells,
} from "../../../core/types/latin-sim.ts";
import { solve } from "../../../core/types/latin-solve.ts";
import {
  candidates,
  cellOf,
  EMPTY,
  type Grid,
  type Hint,
  hintToward,
  type Pos,
  repeats,
} from "../../board/digits.ts";

// The pure part of the latin board: what counts as a clash here (a repeat in
// a line, or a sign that is not true), and the next hint. Writing digits is
// shared (board/digits.ts). No DOM, no i18n.

/** Whether two cells share a row or a column (a cell is its own peer). */
export const peers = (a: Pos, b: Pos) => a.r === b.r || a.c === b.c;

/** Keys "r,c" of the filled cells in a repeat or on a sign that is not true. */
export function clashes(signs: readonly Sign[], grid: Grid): Set<string> {
  const out = repeats(grid, peers);
  for (const s of signs)
    if (broken(grid, s))
      for (const [r, c] of signCells(s)) out.add(`${r},${c}`);
  return out;
}

/** How many numbers empty cell `at` can still hold: free in its row and
 * column, and with room for the cell at the other end of each sign. */
export function room(data: LatinData, grid: Grid, at: Pos): number {
  const free = candidates(grid, at, peers).map(Number);
  /** The least and the most a neighbour is or can be. */
  const ends = (r: number, c: number) => {
    const d = cellOf(grid, r, c);
    const all =
      d === EMPTY ? candidates(grid, { r, c }, peers).map(Number) : [Number(d)];
    return { least: Math.min(...all), most: Math.max(...all) };
  };
  return free.filter((v) =>
    data.signs.every((s) => {
      const [large, small] = signCells(s);
      if (large[0] === at.r && large[1] === at.c)
        return v > ends(...small).least;
      if (small[0] === at.r && small[1] === at.c)
        return v < ends(...large).most;
      return true;
    }),
  ).length;
}

/** A submission's grid, only when the core rules accept it; else the givens. */
export function reviewGrid(data: LatinData, submission: unknown): Grid {
  const g = (submission as { grid?: unknown } | null)?.grid;
  return check(data, g).ok ? (g as Grid) : data.givens;
}

// One solve per level data object (the hint button may be pressed many times).
const solutions = new WeakMap<LatinData, Grid | null>();

/** One hint (hintToward). Null when solved or unsolvable. */
export function nextHint(data: LatinData, grid: Grid): Hint | null {
  if (!solutions.has(data)) solutions.set(data, solve(data));
  const sol = solutions.get(data);
  return sol ? hintToward(sol, grid, (at) => room(data, grid, at)) : null;
}
