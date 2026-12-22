import type { VerifyResult } from "./common.ts";

// The rules of the link type (Color Pairs): a board with pairs of dots. Join
// the two dots of each pair with a line that goes from cell to cell, never
// diagonally. Lines never meet, and every cell belongs to one. A line may run
// beside itself. Pure, no zod, never throws.

export const MIN_SIDE = 4;
export const MAX_SIDE = 7;
export const MIN_PAIRS = 2;
/** The view has a color and a mark for each. */
export const MAX_PAIRS = 8;

/** x from the left, y from the top. */
export type Dot = { x: number; y: number };
export type LinkData = { w: number; h: number; pairs: { a: Dot; b: Dot }[] };

export type Cell = [number, number];
/** The cells of a line, from one dot on. */
export type Line = Cell[];

export const sameCell = (a: Readonly<Cell>, b: Readonly<Cell>) =>
  a[0] === b[0] && a[1] === b[1];

export const beside = (a: Readonly<Cell>, b: Readonly<Cell>) =>
  Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) === 1;

/** The pair whose dot is on the cell, or -1. */
export const pairAt = (d: LinkData, [x, y]: Readonly<Cell>): number =>
  d.pairs.findIndex(({ a, b }) =>
    [a, b].some((dot) => dot.x === x && dot.y === y),
  );

const inside = (n: unknown, size: number): boolean =>
  Number.isInteger(n) && (n as number) >= 0 && (n as number) < size;

/** A string problem with the level data, or undefined. Never throws. */
export function levelProblem(data: unknown): string | undefined {
  const { w, h, pairs } = (data ?? {}) as Partial<Record<string, unknown>>;
  for (const n of [w, h])
    if (
      !Number.isInteger(n) ||
      !inside((n as number) - MIN_SIDE, MAX_SIDE - MIN_SIDE + 1)
    )
      return `the sides must be ${MIN_SIDE}..${MAX_SIDE}`;
  if (
    !Array.isArray(pairs) ||
    pairs.length < MIN_PAIRS ||
    pairs.length > MAX_PAIRS
  )
    return `need ${MIN_PAIRS}..${MAX_PAIRS} pairs`;
  const taken = new Set<string>();
  for (const pair of pairs)
    for (const dot of [pair?.a, pair?.b]) {
      if (!inside(dot?.x, w as number) || !inside(dot?.y, h as number))
        return "a dot is off the board";
      taken.add(`${dot.x},${dot.y}`);
    }
  if (taken.size < 2 * pairs.length) return "two dots share a cell";
  return undefined;
}

/**
 * Check submitted lines against a level, one per pair, from `a` to `b`:
 * bad-lines (not that many lists of cells on the board), ends (one does not
 * join its dots), step (one jumps or goes diagonally), meet (a cell is used
 * twice), empty (a cell is left over). Never throws.
 */
export function check(d: LinkData, paths: unknown): VerifyResult {
  const isCell = (c: unknown) =>
    Array.isArray(c) &&
    c.length === 2 &&
    inside(c[0], d.w) &&
    inside(c[1], d.h);
  if (
    !Array.isArray(paths) ||
    paths.length !== d.pairs.length ||
    !paths.every((p) => Array.isArray(p) && p.length > 0 && p.every(isCell))
  )
    return { ok: false, reason: "bad-lines" };
  const lines: Line[] = paths;
  const used = new Set<string>();
  let cells = 0;
  for (const [i, line] of lines.entries()) {
    const { a, b } = d.pairs[i] as LinkData["pairs"][0];
    if (
      !sameCell(line[0] as Cell, [a.x, a.y]) ||
      !sameCell(line[line.length - 1] as Cell, [b.x, b.y])
    )
      return { ok: false, reason: "ends" };
    if (line.some((c, k) => k > 0 && !beside(line[k - 1] as Cell, c)))
      return { ok: false, reason: "step" };
    for (const [x, y] of line) used.add(`${x},${y}`);
    cells += line.length;
  }
  if (used.size < cells) return { ok: false, reason: "meet" };
  if (cells < d.w * d.h) return { ok: false, reason: "empty" };
  return { ok: true };
}
