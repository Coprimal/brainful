import type { VerifyResult } from "./common.ts";

// The rules of the sudoku6 type: a 6x6 grid, each digit 1-6 once per row,
// column and 2x3 box, every given kept. Pure, no zod, never throws.

export const SIZE = 6;
export const BOX_H = 2;
export const BOX_W = 3;
export const EMPTY = ".";

export type Sudoku6Data = { givens: string[] };

const ROW = /^[1-6.]{6}$/;

/** Whether `v` is SIZE rows of SIZE chars, each `1`-`6` or `.`. */
export function isGrid(v: unknown): v is string[] {
  return (
    Array.isArray(v) &&
    v.length === SIZE &&
    v.every((r) => typeof r === "string" && ROW.test(r))
  );
}

/** The box index (0..5, row-major) of a cell. */
export function boxOf(r: number, c: number): number {
  return Math.floor(r / BOX_H) * (SIZE / BOX_W) + Math.floor(c / BOX_W);
}

/** The first rule a grid's filled cells break, ignoring empty cells. */
export function clash(grid: string[]): "row" | "col" | "box" | undefined {
  const rows = new Set<string>();
  const cols = new Set<string>();
  const boxes = new Set<string>();
  let found: "row" | "col" | "box" | undefined;
  const rank = { row: 0, col: 1, box: 2 } as const;
  const note = (kind: "row" | "col" | "box") => {
    if (found === undefined || rank[kind] < rank[found]) found = kind;
  };
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const ch = (grid[r] as string)[c] as string;
      if (ch === EMPTY) continue;
      const rk = `${r}:${ch}`;
      const ck = `${c}:${ch}`;
      const bk = `${boxOf(r, c)}:${ch}`;
      if (rows.has(rk)) note("row");
      if (cols.has(ck)) note("col");
      if (boxes.has(bk)) note("box");
      rows.add(rk);
      cols.add(ck);
      boxes.add(bk);
    }
  }
  return found;
}

/** A string problem with the level data, or undefined. Never throws. */
export function levelProblem(data: unknown): string | undefined {
  const { givens } = (data ?? {}) as Partial<Record<string, unknown>>;
  if (!isGrid(givens)) return "givens must be 6 rows of 6 chars, 1-6 or .";
  const bad = clash(givens);
  if (bad !== undefined) return `givens clash in a ${bad}`;
  if (!givens.some((r) => r.includes(EMPTY)))
    return "the board is already full";
  return undefined;
}

/**
 * Check a submitted grid against a level. Order: not-full, givens-changed,
 * row, col, box. Never throws.
 */
export function check(data: Sudoku6Data, grid: unknown): VerifyResult {
  if (!isGrid(grid) || grid.some((r) => r.includes(EMPTY)))
    return { ok: false, reason: "not-full" };
  for (let r = 0; r < SIZE; r++) {
    const given = data.givens[r] ?? "";
    for (let c = 0; c < SIZE; c++) {
      const g = given[c];
      if (g !== undefined && g !== EMPTY && g !== grid[r]?.[c])
        return { ok: false, reason: "givens-changed" };
    }
  }
  const bad = clash(grid);
  if (bad !== undefined) return { ok: false, reason: bad };
  return { ok: true };
}
