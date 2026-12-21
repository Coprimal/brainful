import type { Sudoku6Data } from "./sudoku6-sim.ts";
import { boxOf, EMPTY, levelProblem, SIZE } from "./sudoku6-sim.ts";

const BUDGET = 2_000_000;

type Search = { found: number; spent: boolean; first: string[] | null };

/** Backtracking search for up to `limit` solutions; keeps the first one. */
function search(d: Sudoku6Data, limit: number): Search {
  const cells: number[] = [];
  const rowUsed = new Array<number>(SIZE).fill(0);
  const colUsed = new Array<number>(SIZE).fill(0);
  const boxUsed = new Array<number>(SIZE).fill(0);
  const empty: number[] = [];
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const ch = (d.givens[r] as string)[c] as string;
      const n = ch === EMPTY ? 0 : Number(ch);
      cells.push(n);
      if (n === 0) {
        empty.push(r * SIZE + c);
        continue;
      }
      const bit = 1 << n;
      rowUsed[r] = (rowUsed[r] as number) | bit;
      colUsed[c] = (colUsed[c] as number) | bit;
      const b = boxOf(r, c);
      boxUsed[b] = (boxUsed[b] as number) | bit;
    }
  }

  let steps = 0;
  let found = 0;
  let first: string[] | null = null;
  const go = (k: number): void => {
    if (found >= limit || steps > BUDGET) return;
    steps++;
    if (k === empty.length) {
      found++;
      if (first === null) {
        first = [];
        for (let r = 0; r < SIZE; r++)
          first.push(cells.slice(r * SIZE, (r + 1) * SIZE).join(""));
      }
      return;
    }
    const i = empty[k] as number;
    const r = Math.floor(i / SIZE);
    const c = i % SIZE;
    const b = boxOf(r, c);
    const used =
      (rowUsed[r] as number) | (colUsed[c] as number) | (boxUsed[b] as number);
    for (let n = 1; n <= SIZE; n++) {
      const bit = 1 << n;
      if (used & bit) continue;
      cells[i] = n;
      rowUsed[r] = (rowUsed[r] as number) | bit;
      colUsed[c] = (colUsed[c] as number) | bit;
      boxUsed[b] = (boxUsed[b] as number) | bit;
      go(k + 1);
      rowUsed[r] = (rowUsed[r] as number) & ~bit;
      colUsed[c] = (colUsed[c] as number) & ~bit;
      boxUsed[b] = (boxUsed[b] as number) & ~bit;
      cells[i] = 0;
      if (found >= limit || steps > BUDGET) return;
    }
  };
  go(0);
  return { found, spent: steps > BUDGET, first };
}

/**
 * Count the solutions of a sudoku6 level, up to 2. Invalid data gives "none"
 * (it has no solution); a spent step budget gives "unknown".
 */
export function unique(
  data: unknown,
): "unique" | "none" | "multiple" | "unknown" {
  if (levelProblem(data) !== undefined) return "none";
  const { found, spent } = search(data as Sudoku6Data, 2);
  if (found > 1) return "multiple";
  if (spent) return "unknown";
  return found === 1 ? "unique" : "none";
}

/** The first solution grid found (the only one of a unique level), or null. */
export function solve(data: unknown): string[] | null {
  if (levelProblem(data) !== undefined) return null;
  return search(data as Sudoku6Data, 1).first;
}
