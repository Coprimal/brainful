import type { LatinData } from "./latin-sim.ts";
import { EMPTY, levelProblem, signCells } from "./latin-sim.ts";

// The search of a latin level: it always fills the cell with the fewest
// numbers left, counting its row, its column and the signs on it.

const BUDGET = 200_000;

type Search = {
  found: number;
  spent: boolean;
  first: string[] | null;
  /** Numbers tried where no cell had only one left. */
  branches: number;
};

const lowest = (mask: number) => 31 - Math.clz32(mask & -mask);
const highest = (mask: number) => 31 - Math.clz32(mask);

const count = (mask: number) => {
  let size = 0;
  for (let b = mask; b; b &= b - 1) size++;
  return size;
};

/** The cells of a level (0 empty) and the numbers that each can still take. */
function boardOf(d: LatinData) {
  const { n } = d;
  const all = (1 << (n + 1)) - 2; // bits 1..n
  const cells = d.givens.flatMap((row) =>
    [...row].map((ch) => (ch === EMPTY ? 0 : Number(ch))),
  );
  const rowUsed = new Array<number>(n).fill(0);
  const colUsed = new Array<number>(n).fill(0);
  cells.forEach((v, i) => {
    if (v === 0) return;
    rowUsed[Math.floor(i / n)] |= 1 << v;
    colUsed[i % n] |= 1 << v;
  });
  // For each cell, the neighbours it must be larger, and smaller, than.
  const over: number[][] = cells.map(() => []);
  const under: number[][] = cells.map(() => []);
  for (const s of d.signs) {
    const [large, small] = signCells(s).map(([r, c]) => r * n + c);
    over[large].push(small);
    under[small].push(large);
  }

  /** What a cell can hold by its value, or its row and column alone. */
  const line = (i: number) =>
    cells[i]
      ? 1 << cells[i]
      : all & ~(rowUsed[Math.floor(i / n)] | colUsed[i % n]);
  /** The same for an empty cell, with the signs on it. */
  const open = (i: number) => {
    let mask = line(i);
    for (const j of over[i]) {
      const other = line(j);
      if (other === 0) return 0;
      mask &= ~((2 << lowest(other)) - 1);
    }
    for (const j of under[i]) {
      const other = line(j);
      if (other === 0) return 0;
      mask &= (1 << highest(other)) - 1;
    }
    return mask;
  };

  /** Writes `v` into the empty cell `i`; 0 empties it again. */
  const put = (i: number, v: number) => {
    const bit = 1 << (v || cells[i]);
    rowUsed[Math.floor(i / n)] ^= bit;
    colUsed[i % n] ^= bit;
    cells[i] = v;
  };
  return { cells, open, put };
}

/** Search for up to `limit` solutions; keeps the first one. */
function search(d: LatinData, limit: number): Search {
  const { n } = d;
  const { cells, open, put } = boardOf(d);
  let steps = 0;
  let branches = 0;
  let found = 0;
  let first: string[] | null = null;
  const go = (): void => {
    steps++;
    let at = -1;
    let mask = 0;
    let fewest = n + 1;
    for (let i = 0; i < cells.length; i++) {
      if (cells[i]) continue;
      const m = open(i);
      const size = count(m);
      if (size === 0) return;
      if (size < fewest) {
        fewest = size;
        at = i;
        mask = m;
      }
    }
    if (at < 0) {
      found++;
      first ??= d.givens.map((_, r) =>
        cells.slice(r * n, (r + 1) * n).join(""),
      );
      return;
    }
    for (let v = 1; v <= n; v++) {
      if (!(mask & (1 << v))) continue;
      if (fewest > 1) branches++;
      put(at, v);
      go();
      put(at, 0);
      if (found >= limit || steps > BUDGET) return;
    }
  };
  go();
  return { found, spent: steps > BUDGET, first, branches };
}

/**
 * Fills the cells that have one number left, round by round, each round from
 * the board that the last one left. `filled` when that fills the whole board.
 */
function singles(d: LatinData): { filled: boolean; rounds: number } {
  const { cells, open, put } = boardOf(d);
  for (let rounds = 0; ; rounds++) {
    const forced = cells.flatMap((v, i) => {
      const mask = v ? 0 : open(i);
      return count(mask) === 1 ? [{ i, v: lowest(mask) }] : [];
    });
    if (forced.length === 0) {
      return { filled: !cells.includes(0), rounds };
    }
    // Two cells of a board without a solution may want the same number.
    for (const { i, v } of forced) {
      if (!(open(i) & (1 << v))) return { filled: false, rounds };
      put(i, v);
    }
  }
}

/** Whether cells with one number left, signs counted, fill the whole board. */
export function direct(data: unknown): boolean {
  if (levelProblem(data) !== undefined) return false;
  return singles(data as LatinData).filled;
}

/**
 * How much work a level with one solution takes: the `rounds` of cells with
 * one number left, and the `branches` that proving the solution needs.
 */
export function work(data: LatinData): { rounds: number; branches: number } {
  return { rounds: singles(data).rounds, branches: search(data, 2).branches };
}

/**
 * Count the solutions of a latin level, up to 2. Invalid data gives "none"
 * (it has no solution); a spent step budget gives "unknown".
 */
export function unique(
  data: unknown,
): "unique" | "none" | "multiple" | "unknown" {
  if (levelProblem(data) !== undefined) return "none";
  const { found, spent } = search(data as LatinData, 2);
  if (found > 1) return "multiple";
  if (spent) return "unknown";
  return found === 1 ? "unique" : "none";
}

/** The first solution grid found (the only one of a unique level), or null. */
export function solve(data: unknown): string[] | null {
  if (levelProblem(data) !== undefined) return null;
  return search(data as LatinData, 1).first;
}
