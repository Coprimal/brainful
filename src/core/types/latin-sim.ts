import type { VerifyResult } from "./common.ts";

// The rules of the latin type: an n x n grid, each number 1 to n once per row
// and column, every given kept, and every sign between two neighbours true.
// Pure, no zod, never throws.

export const MIN_SIZE = 4;
export const MAX_SIZE = 6;
export const EMPTY = ".";

/**
 * A sign on the edge between cell (x, y) and its neighbour on the right ("r")
 * or below ("d"). ">": the cell holds the larger number; "<": the smaller.
 */
export type Sign = { x: number; y: number; side: "r" | "d"; kind: ">" | "<" };
export type LatinData = { n: number; givens: string[]; signs: Sign[] };

/** The two cells of a sign, the one with the larger number first, as [r, c]. */
export function signCells(s: Sign): [[number, number], [number, number]] {
  const here: [number, number] = [s.y, s.x];
  const there: [number, number] =
    s.side === "r" ? [s.y, s.x + 1] : [s.y + 1, s.x];
  return s.kind === ">" ? [here, there] : [there, here];
}

/** Whether `v` is n rows of n chars, each `1`-`n` or `.`. */
export function isGrid(v: unknown, n: number): v is string[] {
  return (
    Array.isArray(v) &&
    v.length === n &&
    v.every(
      (r) =>
        typeof r === "string" &&
        r.length === n &&
        [...r].every((ch) => ch === EMPTY || (ch >= "1" && ch <= String(n))),
    )
  );
}

/** Whether both cells of a sign are filled and the sign is not true. */
export function broken(grid: readonly string[], s: Sign): boolean {
  const [[r1, c1], [r2, c2]] = signCells(s);
  const large = grid[r1]?.[c1] ?? EMPTY;
  const small = grid[r2]?.[c2] ?? EMPTY;
  return large !== EMPTY && small !== EMPTY && large <= small;
}

/** The first rule a grid's filled cells break, ignoring empty cells. */
export function clash(
  grid: readonly string[],
  signs: readonly Sign[],
): "row" | "col" | "sign" | undefined {
  const twice = (line: string[]) => {
    const full = line.filter((ch) => ch !== EMPTY);
    return new Set(full).size < full.length;
  };
  const rows = grid.map((r) => [...r]);
  if (rows.some(twice)) return "row";
  if (rows.some((_, c) => twice(rows.map((r) => r[c] ?? EMPTY)))) return "col";
  return signs.some((s) => broken(grid, s)) ? "sign" : undefined;
}

function signProblem(v: unknown, n: number): string | undefined {
  if (!Array.isArray(v)) return "signs must be a list";
  const seen = new Set<string>();
  for (const s of v as Partial<Sign>[]) {
    const { x, y, side, kind } = s ?? {};
    if (
      !Number.isInteger(x) ||
      !Number.isInteger(y) ||
      (side !== "r" && side !== "d") ||
      (kind !== ">" && kind !== "<")
    )
      return "a sign needs x, y, side r or d, and kind > or <";
    const [cx, cy] = [x as number, y as number];
    const right = side === "r" ? n - 1 : n;
    const down = side === "d" ? n - 1 : n;
    if (cx < 0 || cy < 0 || cx >= right || cy >= down)
      return "a sign is off the board";
    const key = `${cx},${cy},${side}`;
    if (seen.has(key)) return "two signs on one edge";
    seen.add(key);
  }
  return undefined;
}

/** A string problem with the level data, or undefined. Never throws. */
export function levelProblem(data: unknown): string | undefined {
  const { n, givens, signs } = (data ?? {}) as Partial<Record<string, unknown>>;
  if (
    typeof n !== "number" ||
    !Number.isInteger(n) ||
    n < MIN_SIZE ||
    n > MAX_SIZE
  )
    return `n must be ${MIN_SIZE} to ${MAX_SIZE}`;
  if (!isGrid(givens, n)) return "givens must be n rows of n chars, 1-n or .";
  const bad = signProblem(signs, n);
  if (bad) return bad;
  const rule = clash(givens, signs as Sign[]);
  if (rule) return `givens clash in a ${rule}`;
  if (!givens.some((r) => r.includes(EMPTY)))
    return "the board is already full";
  return undefined;
}

/**
 * Check a submitted grid against a level. Order: not-full, givens-changed,
 * row, col, sign. Never throws.
 */
export function check(data: LatinData, grid: unknown): VerifyResult {
  if (!isGrid(grid, data.n) || grid.some((r) => r.includes(EMPTY)))
    return { ok: false, reason: "not-full" };
  const kept = data.givens.every((row, r) =>
    [...row].every((g, c) => g === EMPTY || g === grid[r]?.[c]),
  );
  if (!kept) return { ok: false, reason: "givens-changed" };
  const bad = clash(grid, data.signs);
  return bad ? { ok: false, reason: bad } : { ok: true };
}
