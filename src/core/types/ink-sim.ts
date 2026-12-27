import { beside, DIRS } from "../room.ts";

// The rules of Days Ago, without zod so that the client shares them.
//
// A drop of ink spreads by one cell a day to the four neighbors of every inked
// cell, not through a wall and not over the edge. The paper shows the ink of
// today, the level says how many days ago each drop fell, and one has to find
// where. The spots of all drops together are exactly the ink of today. No two
// drops fell on the same cell.
//
// A level is a text map, one string for each row: `.` clean, `#` a wall, `o`
// ink; and the ages of its drops in days.

export const MAX_SIDE = 8;
export const MAX_DROPS = 6;
export const MAX_AGE = 4;

/** A level's `data` once it has passed the schema. */
export type InkData = { rows: string[]; ages: number[] };

/** What stays: cell i is (i % w, floor(i / w)), `cells` as in the map. */
export type Paper = { w: number; h: number; cells: string[]; ages: number[] };

/** A drop that fell on `cell`, `age` days ago. */
export type Drop = { cell: number; age: number };

/** Why `data` is no level, or undefined when it is one. Never throws. */
export function levelProblem(data: unknown): string | undefined {
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    return "not-an-object";
  }
  const { rows, ages } = data as Record<string, unknown>;
  if (!Array.isArray(rows) || rows.length < 1 || rows.length > MAX_SIDE) {
    return "size";
  }
  if (!rows.every((r) => typeof r === "string")) return "not-text";
  const w = (rows[0] as string).length;
  if (w < 1 || w > MAX_SIDE) return "size";
  if (rows.some((r) => r.length !== w)) return "not-rectangular";
  if (!rows.every((r) => /^[.#o]*$/.test(r))) return "bad-character";
  if (!Array.isArray(ages) || ages.length < 1 || ages.length > MAX_DROPS) {
    return "drops";
  }
  if (!ages.every((a) => Number.isInteger(a) && a >= 1 && a <= MAX_AGE)) {
    return "bad-age";
  }
  return undefined;
}

/** The paper of a level, or null (see `levelProblem`). */
export function parsePaper(data: unknown): Paper | null {
  if (levelProblem(data) !== undefined) return null;
  const { rows, ages } = data as InkData;
  return {
    w: (rows[0] as string).length,
    h: rows.length,
    cells: [...rows.join("")],
    ages,
  };
}

/**
 * The cells a drop on `cell` covers after `days`, the nearest first. It also
 * runs onto clean paper: that is what makes a drop wrong.
 */
export function spread(
  paper: Pick<Paper, "w" | "h" | "cells">,
  cell: number,
  days: number,
): number[] {
  const spot = new Set([cell]);
  let rim = [cell];
  for (let day = 0; day < days; day++) {
    rim = rim
      .flatMap((at) => DIRS.map((dir) => beside(paper, at, dir)))
      .filter((to) => to >= 0 && paper.cells[to] !== "#" && !spot.has(to));
    for (const to of rim) spot.add(to);
  }
  return [...spot];
}

/** Why these drops do not make the ink of today, or undefined when they do. */
export function problemOf(
  paper: Paper,
  drops: readonly Drop[],
): string | undefined {
  const { cells, ages } = paper;
  const sorted = (list: readonly number[]) => [...list].sort().join();
  if (sorted(drops.map((d) => d.age)) !== sorted(ages)) return "wrong-ages";
  // A cell that is not on the paper counts as a wall.
  if (drops.some((d) => (cells[d.cell] ?? "#") === "#")) return "on-a-wall";
  if (new Set(drops.map((d) => d.cell)).size < drops.length) {
    return "same-cell";
  }
  const spots = new Set(drops.flatMap((d) => spread(paper, d.cell, d.age)));
  if ([...spots].some((cell) => cells[cell] !== "o")) return "too-much-ink";
  return cells.some((c, cell) => c === "o" && !spots.has(cell))
    ? "too-little-ink"
    : undefined;
}
