import type { BalanceData } from "./balance-sim.ts";
import { EMPTY, levelProblem, markOther } from "./balance-sim.ts";

const BUDGET = 200_000;

type Search = { found: number; spent: boolean; first: string[] | null };

// Cells are row-major: -1 empty, 0 (●), 1 (■).
type Board = {
  n: number;
  /** Per cell: the cells it is marked against, with "same" or not. */
  links: [number, boolean][][];
};

/** Whether `v` fits at empty cell `i` against the filled cells. */
function fits(b: Board, cells: Int8Array, i: number, v: number): boolean {
  const { n } = b;
  const r = Math.floor(i / n);
  const c = i % n;
  const at = (rr: number, cc: number) =>
    rr < 0 || cc < 0 || rr >= n || cc >= n
      ? -1
      : (cells[rr * n + cc] as number);
  let row = 0;
  let col = 0;
  for (let k = 0; k < n; k++) {
    if (at(r, k) === v) row++;
    if (at(k, c) === v) col++;
  }
  if (row >= n / 2 || col >= n / 2) return false;
  for (const [a, z] of [
    [-2, -1],
    [-1, 1],
    [1, 2],
  ] as const) {
    if (at(r, c + a) === v && at(r, c + z) === v) return false;
    if (at(r + a, c) === v && at(r + z, c) === v) return false;
  }
  for (const [j, same] of b.links[i] as [number, boolean][]) {
    const w = cells[j] as number;
    if (w !== -1 && (w === v) !== same) return false;
  }
  return true;
}

/** Fill every forced cell; false on a cell where neither symbol fits. */
function propagate(b: Board, cells: Int8Array): boolean {
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i < cells.length; i++) {
      if (cells[i] !== -1) continue;
      const zero = fits(b, cells, i, 0);
      const one = fits(b, cells, i, 1);
      if (!zero && !one) return false;
      if (zero !== one) {
        cells[i] = zero ? 0 : 1;
        changed = true;
      }
    }
  }
  return true;
}

/** Propagation plus backtracking for up to `limit` solutions. */
function search(d: BalanceData, limit: number): Search {
  const { n } = d;
  const links: [number, boolean][][] = Array.from({ length: n * n }, () => []);
  for (const m of d.marks ?? []) {
    const [ox, oy] = markOther(m);
    const a = m.y * n + m.x;
    const o = oy * n + ox;
    (links[a] as [number, boolean][]).push([o, m.kind === "="]);
    (links[o] as [number, boolean][]).push([a, m.kind === "="]);
  }
  const board: Board = { n, links };
  const start = new Int8Array(n * n);
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const ch = (d.givens[r] as string)[c] as string;
      start[r * n + c] = ch === EMPTY ? -1 : Number(ch);
    }
  }

  let steps = 0;
  let found = 0;
  let first: string[] | null = null;
  const go = (cells: Int8Array): void => {
    if (found >= limit || steps > BUDGET) return;
    steps++;
    if (!propagate(board, cells)) return;
    const i = cells.indexOf(-1);
    if (i < 0) {
      found++;
      if (first === null) {
        first = [];
        for (let r = 0; r < n; r++)
          first.push(Array.from(cells.subarray(r * n, (r + 1) * n)).join(""));
      }
      return;
    }
    for (const v of [0, 1]) {
      if (!fits(board, cells, i, v)) continue;
      const next = cells.slice();
      next[i] = v;
      go(next);
      if (found >= limit || steps > BUDGET) return;
    }
  };
  go(start);
  return { found, spent: steps > BUDGET, first };
}

/**
 * Count the solutions of a balance level, up to 2. Invalid data gives "none"
 * (it has no solution); a spent step budget gives "unknown".
 */
export function unique(
  data: unknown,
): "unique" | "none" | "multiple" | "unknown" {
  if (levelProblem(data) !== undefined) return "none";
  const { found, spent } = search(data as BalanceData, 2);
  if (found > 1) return "multiple";
  if (spent) return "unknown";
  return found === 1 ? "unique" : "none";
}

/** The first solution grid found (the only one of a unique level), or null. */
export function solve(data: unknown): string[] | null {
  if (levelProblem(data) !== undefined) return null;
  return search(data as BalanceData, 1).first;
}
