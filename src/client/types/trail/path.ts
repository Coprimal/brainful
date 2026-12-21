import {
  type Cell,
  check,
  type TrailData,
} from "../../../core/types/trail-sim.ts";
import { solve } from "../../../core/types/trail-solve.ts";

// The pure part of the trail board: how a path grows and shrinks. Legality is
// never re-derived here: a path may grow while the core `check` finds nothing
// wrong except that cells are left (or, once full, a wrong end). No DOM, no i18n.

export type Path = Cell[];

const sameCell = (a: Cell, b: Cell) => a[0] === b[0] && a[1] === b[1];

/** A prefix the core rules accept so far (it may still be unfinished or ended wrongly). */
export function valid(data: TrailData, path: Path): boolean {
  const r = check(data, path);
  return r.ok || r.reason === "cells-left" || r.reason === "bad-end";
}

/**
 * Apply a cell the player reached: start on clue 1, step to a legal neighbour of
 * the head, or jump back to a cell already on the path (cutting the rest).
 * Anything else gives the same path object back.
 */
export function enter(data: TrailData, path: Path, cell: Cell): Path {
  const at = path.findIndex((p) => sameCell(p, cell));
  if (at >= 0) return at === path.length - 1 ? path : path.slice(0, at + 1);
  const next: Path = [...path, cell];
  return valid(data, next) ? next : path;
}

/**
 * Whether a drag's live tail may reach toward `cell`: a legal next cell for
 * the head, or the previous cell (the last step shrinks as the finger goes
 * back). Never through a wall, off the board or onto another path cell.
 */
export function canStep(data: TrailData, path: Path, cell: Cell): boolean {
  const prev = path[path.length - 2];
  if (prev && sameCell(prev, cell)) return true;
  if (path.length === 0 || path.some((p) => sameCell(p, cell))) return false;
  const [x, y] = cell;
  if (x < 0 || y < 0 || x >= data.w || y >= data.h) return false;
  return valid(data, [...path, cell]);
}

/** One step back; the empty path stays empty. */
export function undo(path: Path): Path {
  return path.length === 0 ? path : path.slice(0, -1);
}

/** Every cell covered: time to hand the path to the core verifier. */
export function full(data: TrailData, path: Path): boolean {
  return path.length === data.w * data.h;
}

// One solve per level data object (the hint button may be pressed many times).
const solutions = new WeakMap<TrailData, Path | null>();
function solution(data: TrailData): Path | undefined {
  if (!solutions.has(data)) solutions.set(data, solve(data) ?? null);
  return solutions.get(data) ?? undefined;
}

/**
 * The path after one hint: the longest prefix that agrees with the solution
 * (at least the clue-1 start) plus the next solution cell. A wrong path is
 * cut back, so a hint also repairs it. The same path object comes back when
 * there is nothing to add (no solution, or already solved).
 */
export function nextHint(data: TrailData, path: Path): Path {
  const sol = solution(data);
  if (!sol) return path;
  let k = 0;
  while (
    k < path.length &&
    k < sol.length &&
    sameCell(path[k] as Cell, sol[k] as Cell)
  )
    k++;
  if (k === sol.length) return path;
  return sol.slice(0, Math.max(k, 1) + 1);
}
