import type { VerifyResult } from "./common.ts";

// The rules of the balance type: an n x n grid (n even, 4..8) of `0` (●) and
// `1` (■), n/2 of each per row and column, never three equal side by side in
// a row or column, `=` edges equal, `x` edges different, every given kept.
// Pure, no zod, never throws.

export const MIN_N = 4;
export const MAX_N = 8;
export const EMPTY = ".";

/** An edge between (x, y) and its right (`r`) or down (`d`) neighbour. */
export type Mark = { x: number; y: number; side: "r" | "d"; kind: "=" | "x" };
export type BalanceData = {
  n: number;
  givens: string[];
  marks?: Mark[] | undefined;
};

export type Clash = "count" | "three" | "mark";

const ROW = /^[01.]+$/;
const isInt = (v: unknown): v is number => Number.isInteger(v);

/** Whether `n` is a board size: an even integer in MIN_N..MAX_N. */
export function isSize(n: unknown): n is number {
  return isInt(n) && n >= MIN_N && n <= MAX_N && n % 2 === 0;
}

/** Whether `v` is n rows of n chars, each `0`, `1` or `.`. */
export function isGrid(v: unknown, n: number): v is string[] {
  return (
    Array.isArray(v) &&
    v.length === n &&
    v.every((r) => typeof r === "string" && r.length === n && ROW.test(r))
  );
}

/** The cell a mark joins (x, y) to, as [x, y]. */
export function markOther(m: Mark): [number, number] {
  return m.side === "r" ? [m.x + 1, m.y] : [m.x, m.y + 1];
}

/**
 * The first rule a grid's filled cells break, ignoring empty cells. Order:
 * count (more than n/2 of one symbol in a line), three, mark.
 */
export function clash(
  n: number,
  grid: string[],
  marks: Mark[] = [],
): Clash | undefined {
  const at = (x: number, y: number) => (grid[y] as string)[x] as string;
  const half = n / 2;
  for (let i = 0; i < n; i++) {
    const counts = { row0: 0, row1: 0, col0: 0, col1: 0 };
    for (let j = 0; j < n; j++) {
      const h = at(j, i);
      const v = at(i, j);
      if (h === "0") counts.row0++;
      if (h === "1") counts.row1++;
      if (v === "0") counts.col0++;
      if (v === "1") counts.col1++;
    }
    if (Math.max(counts.row0, counts.row1, counts.col0, counts.col1) > half)
      return "count";
  }
  for (let i = 0; i < n; i++) {
    for (let j = 0; j + 2 < n; j++) {
      const h = at(j, i);
      if (h !== EMPTY && h === at(j + 1, i) && h === at(j + 2, i))
        return "three";
      const v = at(i, j);
      if (v !== EMPTY && v === at(i, j + 1) && v === at(i, j + 2))
        return "three";
    }
  }
  for (const m of marks) {
    const [ox, oy] = markOther(m);
    const a = at(m.x, m.y);
    const b = at(ox, oy);
    if (a === EMPTY || b === EMPTY) continue;
    if ((m.kind === "=") !== (a === b)) return "mark";
  }
  return undefined;
}

/** A string problem with the marks, or undefined. Never throws. */
function marksProblem(n: number, marks: unknown): string | undefined {
  if (marks === undefined) return undefined;
  if (!Array.isArray(marks)) return "bad marks";
  const keys = new Set<string>();
  for (const m of marks as Partial<Mark>[]) {
    if (!m || !isInt(m.x) || !isInt(m.y)) return "bad mark";
    if (m.side !== "r" && m.side !== "d") return "bad mark side";
    if (m.kind !== "=" && m.kind !== "x") return "bad mark kind";
    if (m.x < 0 || m.y < 0 || m.x >= n || m.y >= n) return "mark out of range";
    if (m.side === "r" && m.x + 1 >= n) return "mark out of range";
    if (m.side === "d" && m.y + 1 >= n) return "mark out of range";
    const key = `${m.x},${m.y},${m.side}`;
    if (keys.has(key)) return "two marks on one edge";
    keys.add(key);
  }
  return undefined;
}

/** A string problem with the level data, or undefined. Never throws. */
export function levelProblem(data: unknown): string | undefined {
  const { n, givens, marks } = (data ?? {}) as Partial<Record<string, unknown>>;
  if (!isSize(n)) return `n must be even, ${MIN_N}..${MAX_N}`;
  if (!isGrid(givens, n)) return "givens must be n rows of n chars, 0, 1 or .";
  const bad = marksProblem(n, marks);
  if (bad !== undefined) return bad;
  const broken = clash(n, givens, marks as Mark[] | undefined);
  if (broken !== undefined) return `givens break the ${broken} rule`;
  if (!givens.some((r) => r.includes(EMPTY)))
    return "the board is already full";
  return undefined;
}

/**
 * Check a submitted grid against a level. Order: not-full (also a grid of
 * another size), givens-changed, count, three, mark. Never throws.
 */
export function check(data: BalanceData, grid: unknown): VerifyResult {
  const { n } = data;
  if (!isGrid(grid, n) || grid.some((r) => r.includes(EMPTY)))
    return { ok: false, reason: "not-full" };
  for (let r = 0; r < n; r++) {
    const given = data.givens[r] ?? "";
    for (let c = 0; c < n; c++) {
      const g = given[c];
      if (g !== undefined && g !== EMPTY && g !== grid[r]?.[c])
        return { ok: false, reason: "givens-changed" };
    }
  }
  const bad = clash(n, grid, data.marks);
  if (bad !== undefined) return { ok: false, reason: bad };
  return { ok: true };
}
