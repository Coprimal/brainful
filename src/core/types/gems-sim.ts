import type { VerifyResult } from "./common.ts";

// The rules of the gems type: an n x n grid (n 5..9) cut into n regions, each
// a letter `A`..`I` and 4-connected. Place n gems: one per row, one per
// column, one per region, no two touching (diagonals included). Pure, no zod,
// never throws.

export const MIN_N = 5;
export const MAX_N = 9;

/** A gem at column x, row y. */
export type Gem = [number, number];
export type GemsData = { n: number; regions: string[] };

const ROW = /^[A-I]+$/;
const isInt = (v: unknown): v is number => Number.isInteger(v);

/** Whether `n` is a board size: an integer in MIN_N..MAX_N. */
export function isSize(n: unknown): n is number {
  return isInt(n) && n >= MIN_N && n <= MAX_N;
}

/** Whether `v` is n rows of n chars, each a letter `A`..`I`. */
export function isGrid(v: unknown, n: number): v is string[] {
  return (
    Array.isArray(v) &&
    v.length === n &&
    v.every((r) => typeof r === "string" && r.length === n && ROW.test(r))
  );
}

/** Whether every region of a grid is one 4-connected piece. */
function connected(n: number, grid: string[]): boolean {
  const at = (x: number, y: number) => (grid[y] as string)[x] as string;
  const seen = new Set<string>();
  const done = new Uint8Array(n * n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (done[y * n + x]) continue;
      const letter = at(x, y);
      if (seen.has(letter)) return false;
      seen.add(letter);
      const stack: [number, number][] = [[x, y]];
      done[y * n + x] = 1;
      while (stack.length > 0) {
        const [cx, cy] = stack.pop() as [number, number];
        for (const [nx, ny] of [
          [cx + 1, cy],
          [cx - 1, cy],
          [cx, cy + 1],
          [cx, cy - 1],
        ] as const) {
          if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
          if (done[ny * n + nx] || at(nx, ny) !== letter) continue;
          done[ny * n + nx] = 1;
          stack.push([nx, ny]);
        }
      }
    }
  }
  return true;
}

/** A string problem with the level data, or undefined. Never throws. */
export function levelProblem(data: unknown): string | undefined {
  const { n, regions } = (data ?? {}) as Partial<Record<string, unknown>>;
  if (!isSize(n)) return `n must be an integer, ${MIN_N}..${MAX_N}`;
  if (!isGrid(regions, n)) return "regions must be n rows of n chars, A to I";
  if (new Set(regions.join("")).size !== n)
    return "there must be exactly n regions";
  if (!connected(n, regions)) return "a region is not connected";
  return undefined;
}

/** Whether `v` is n distinct cells, each [x, y] inside an n x n board. */
function isPlacement(v: unknown, n: number): v is Gem[] {
  if (!Array.isArray(v) || v.length !== n) return false;
  const keys = new Set<number>();
  for (const g of v as unknown[]) {
    if (!Array.isArray(g) || g.length !== 2) return false;
    const [x, y] = g as unknown[];
    if (!isInt(x) || !isInt(y) || x < 0 || y < 0 || x >= n || y >= n)
      return false;
    keys.add(y * n + x);
  }
  return keys.size === n;
}

/**
 * Check submitted gems against a level. Order: count (not exactly n distinct
 * cells inside the board), row, col, region, touch. Never throws.
 */
export function check(data: GemsData, gems: unknown): VerifyResult {
  const { n, regions } = data;
  if (!isPlacement(gems, n)) return { ok: false, reason: "count" };
  const rows = new Set(gems.map(([, y]) => y));
  if (rows.size !== n) return { ok: false, reason: "row" };
  const cols = new Set(gems.map(([x]) => x));
  if (cols.size !== n) return { ok: false, reason: "col" };
  const letters = new Set(gems.map(([x, y]) => (regions[y] ?? "")[x]));
  if (letters.size !== n) return { ok: false, reason: "region" };
  for (let i = 0; i < n; i++) {
    const [ax, ay] = gems[i] as Gem;
    for (let j = i + 1; j < n; j++) {
      const [bx, by] = gems[j] as Gem;
      if (Math.abs(ax - bx) <= 1 && Math.abs(ay - by) <= 1)
        return { ok: false, reason: "touch" };
    }
  }
  return { ok: true };
}
