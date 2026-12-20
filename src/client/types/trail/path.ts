import {
  type Cell,
  check,
  type TrailData,
} from "../../../core/types/trail-sim.ts";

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

/** One step back; the empty path stays empty. */
export function undo(path: Path): Path {
  return path.length === 0 ? path : path.slice(0, -1);
}

/** Every cell covered: time to hand the path to the core verifier. */
export function full(data: TrailData, path: Path): boolean {
  return path.length === data.w * data.h;
}
