import {
  check,
  type Gem,
  type GemsData,
} from "../../../core/types/gems-sim.ts";
import { solve } from "../../../core/types/gems-solve.ts";

// The pure part of the gems board: cycling cells, the gems that break a rule,
// the region ids and the next hint. A grid is n strings of n chars: `.`
// (empty), `x` (a dot, the player's "no gem" mark) or `G` (a gem). Only gems
// count: the core verifier gets their cells as [x, y]. No DOM, no i18n.

export type Grid = string[];
export type Pos = { r: number; c: number };

export const EMPTY = ".";
export const DOT = "x";
export const GEM = "G";

/** A tap's order: empty, dot, gem, empty again. */
const CYCLE = [EMPTY, DOT, GEM] as const;

const at = (g: Grid, r: number, c: number) => g[r]?.[c] ?? EMPTY;
const key = (r: number, c: number) => `${r},${c}`;

/** An empty n x n grid. */
export function emptyGrid(n: number): Grid {
  return Array.from({ length: n }, () => EMPTY.repeat(n));
}

/** The mark after `v` in the tap order (`dir` 1), or before it (-1). */
export function cycle(v: string, dir: 1 | -1 = 1): string {
  const i = Math.max(0, CYCLE.indexOf(v as (typeof CYCLE)[number]));
  return CYCLE[(i + dir + CYCLE.length) % CYCLE.length] as string;
}

/**
 * The grid with `v` (`.`, `x` or `G`) in cell (r, c). The same grid object
 * comes back when nothing changes: the same mark or a cell off the board.
 */
export function setCell(grid: Grid, r: number, c: number, v: string): Grid {
  const n = grid.length;
  if (r < 0 || c < 0 || r >= n || c >= n || at(grid, r, c) === v) return grid;
  return grid.map((row, i) =>
    i === r ? row.slice(0, c) + v + row.slice(c + 1) : row,
  );
}

/** The gems on the grid as [x, y], row by row: the submission's shape. */
export function gemsOf(grid: Grid): Gem[] {
  const out: Gem[] = [];
  grid.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) if (row[x] === GEM) out.push([x, y]);
  });
  return out;
}

/** Region id per cell, [y][x]: the letter's place in the alphabet (A is 1). */
export function regionIds(data: GemsData): number[][] {
  return data.regions.map((row) => [...row].map((ch) => ch.charCodeAt(0) - 64));
}

/** Whether two gems share a row, column or region, or touch (diagonals too). */
function clash(data: GemsData, [ax, ay]: Gem, [bx, by]: Gem): boolean {
  if (ax === bx || ay === by) return true;
  if (Math.abs(ax - bx) <= 1 && Math.abs(ay - by) <= 1) return true;
  return data.regions[ay]?.[ax] === data.regions[by]?.[bx];
}

/**
 * Keys "r,c" of every gem that breaks a rule with another gem: the same row,
 * column or region, or touching. Dots never count.
 */
export function clashes(data: GemsData, grid: Grid): Set<string> {
  const gems = gemsOf(grid);
  const out = new Set<string>();
  for (let i = 0; i < gems.length; i++)
    for (let j = i + 1; j < gems.length; j++) {
      const a = gems[i] as Gem;
      const b = gems[j] as Gem;
      if (!clash(data, a, b)) continue;
      out.add(key(a[1], a[0]));
      out.add(key(b[1], b[0]));
    }
  return out;
}

/** n gems and no clash: the answer, time to hand it to the verifier. */
export function complete(data: GemsData, grid: Grid): boolean {
  return gemsOf(grid).length === data.n && clashes(data, grid).size === 0;
}

/** A submission's gems on a grid, only when the core rules accept them; else
 * an empty grid. */
export function reviewGrid(data: GemsData, submission: unknown): Grid {
  const g = (submission as { gems?: unknown } | null)?.gems;
  let grid = emptyGrid(data.n);
  if (!check(data, g).ok) return grid;
  for (const [x, y] of g as Gem[]) grid = setCell(grid, y, x, GEM);
  return grid;
}

// One solve per level data object (the hint button may be pressed many times).
const solutions = new WeakMap<GemsData, Gem[] | null>();
function solution(data: GemsData): Gem[] | undefined {
  if (!solutions.has(data)) solutions.set(data, solve(data));
  return solutions.get(data) ?? undefined;
}

/**
 * The cells no placed gem rules out: outside every row, column and region
 * that holds a gem, and touching no gem.
 */
function openCells(data: GemsData, gems: Gem[]): Gem[] {
  const out: Gem[] = [];
  for (let y = 0; y < data.n; y++)
    for (let x = 0; x < data.n; x++)
      if (!gems.some((g) => clash(data, g, [x, y]))) out.push([x, y]);
  return out;
}

export type Hint = Pos & { v: string };

/**
 * One hint: the first wrong gem (row by row) goes; with none wrong, a gem
 * where a row, column or region without one has a single open cell left (the
 * most deducible), else the first missing gem of the solution. A dot there is
 * replaced. Null when solved or unsolvable.
 */
export function nextHint(data: GemsData, grid: Grid): Hint | null {
  const sol = solution(data);
  if (!sol) return null;
  const right = new Set(sol.map(([x, y]) => key(y, x)));
  const gems = gemsOf(grid);
  for (const [x, y] of gems)
    if (!right.has(key(y, x))) return { r: y, c: x, v: EMPTY };
  const missing = sol.filter(([x, y]) => at(grid, y, x) !== GEM);
  const first = missing[0];
  if (!first) return null;
  const open = openCells(data, gems);
  // Each unit (row, column, region) without a gem, by its open cells.
  const units = new Map<string, Gem[]>();
  for (const cell of open) {
    const [x, y] = cell;
    for (const u of [`r${y}`, `c${x}`, `g${data.regions[y]?.[x]}`])
      units.set(u, [...(units.get(u) ?? []), cell]);
  }
  for (const cells of units.values()) {
    const only = cells.length === 1 ? cells[0] : undefined;
    if (only && right.has(key(only[1], only[0])))
      return { r: only[1], c: only[0], v: GEM };
  }
  return { r: first[1], c: first[0], v: GEM };
}
