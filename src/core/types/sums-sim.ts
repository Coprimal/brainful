import { isRect, type Rect, sameRect } from "../rect.ts";
import type { VerifyResult } from "./common.ts";

// The rules of the sums type (Sum Hunt): a board of digits and one target.
// Find every rectangle whose digits add up to the target; a single cell is a
// rectangle too, and rectangles may overlap. Pure, no zod, never throws.

export const MIN_SIDE = 3;
export const MAX_SIDE = 7;
/** Every digit is 9 at most, so no rectangle adds up to more. */
export const MAX_TARGET = 9 * MAX_SIDE * MAX_SIDE;
/** How many rectangles a board hides: more would bury its digits. */
export const MIN_FINDS = 2;
export const MAX_FINDS = 8;

/** `rows`: a string of digits (1 to 9) per row, all as long. */
export type SumsData = { rows: string[]; target: number };

/** The sum of the digits in r (inside the board). */
export function sumOf(d: SumsData, r: Rect): number {
  let sum = 0;
  for (let y = r.y; y < r.y + r.h; y++)
    for (let x = r.x; x < r.x + r.w; x++) sum += Number(d.rows[y]?.[x]);
  return sum;
}

/** Every rectangle of the board (at most 784). */
export function allRects(d: SumsData): Rect[] {
  const [cols, rows] = [d.rows[0]?.length ?? 0, d.rows.length];
  const out: Rect[] = [];
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++)
      for (let h = 1; y + h <= rows; h++)
        for (let w = 1; x + w <= cols; w++) out.push({ x, y, w, h });
  return out;
}

/** Every rectangle that adds up to the target, in reading order. */
export const findsOf = (d: SumsData): Rect[] =>
  allRects(d).filter((r) => sumOf(d, r) === d.target);

/** A string problem with the level data, or undefined. Never throws. */
export function levelProblem(data: unknown): string | undefined {
  const { rows, target } = (data ?? {}) as Partial<Record<string, unknown>>;
  const fits = (n: number) => n >= MIN_SIDE && n <= MAX_SIDE;
  if (!Array.isArray(rows) || !fits(rows.length))
    return `need ${MIN_SIDE}..${MAX_SIDE} rows`;
  const w = typeof rows[0] === "string" ? rows[0].length : 0;
  if (!fits(w)) return `a row needs ${MIN_SIDE}..${MAX_SIDE} digits`;
  for (const row of rows as unknown[])
    if (typeof row !== "string" || row.length !== w || !/^[1-9]+$/.test(row))
      return "each row must be digits 1 to 9, all rows as long";
  if (!Number.isInteger(target) || (target as number) < 1)
    return "the target must be a whole number from 1";
  const n = findsOf(data as SumsData).length;
  if (n < MIN_FINDS || n > MAX_FINDS)
    return `${n} rectangles have that sum; need ${MIN_FINDS}..${MAX_FINDS}`;
  return undefined;
}

/**
 * Check submitted rectangles against a level: out-of-board (not a list of
 * whole rectangles inside the board), sum (one adds up to something else),
 * twice, missing. Never throws.
 */
export function check(d: SumsData, rects: unknown): VerifyResult {
  const [w, h] = [d.rows[0]?.length ?? 0, d.rows.length];
  if (!Array.isArray(rects) || !rects.every((r) => isRect(r, w, h)))
    return { ok: false, reason: "out-of-board" };
  const list: Rect[] = rects;
  if (list.some((r) => sumOf(d, r) !== d.target))
    return { ok: false, reason: "sum" };
  if (list.some((r, i) => list.findIndex((o) => sameRect(o, r)) !== i))
    return { ok: false, reason: "twice" };
  if (list.length !== findsOf(d).length)
    return { ok: false, reason: "missing" };
  return { ok: true };
}

/** How many rectangles an easy level has to find, and its longest one. */
const EASY_FINDS = 3;
const EASY_LENGTH = 3;

/**
 * Whether looking along the rows and columns finds them all: few to find,
 * each 2 or 3 cells in one line.
 */
export function direct(data: unknown): boolean {
  if (levelProblem(data)) return false;
  const finds = findsOf(data as SumsData);
  return (
    finds.length <= EASY_FINDS &&
    finds.every(
      ({ w, h }) => Math.min(w, h) === 1 && w * h >= 2 && w * h <= EASY_LENGTH,
    )
  );
}
