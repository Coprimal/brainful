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

/**
 * How plain a step is, from the plainest on: 1 the last empty cell of a row,
 * column or box; 2 the only place for a digit in a box; 3 the only place for a
 * digit in a row or column; 4 the only digit a cell can take.
 */
export type Kind = 1 | 2 | 3 | 4;

/** A step taken, and how many cells steps of its kind could fill just then. */
export type Step = { kind: Kind; open: number };

const KINDS: readonly Kind[] = [1, 2, 3, 4];
const LINE = [...Array(SIZE).keys()];
const CELLS = [...Array(SIZE * SIZE).keys()];
const ROWS = LINE.map((r) => LINE.map((c) => r * SIZE + c));
const COLS = LINE.map((c) => LINE.map((r) => r * SIZE + c));
const BOXES = LINE.map((b) =>
  CELLS.filter((i) => boxOf(Math.floor(i / SIZE), i % SIZE) === b),
);
const LINES = [...ROWS, ...COLS];
const UNITS = [...LINES, ...BOXES];
const UNITS_OF = CELLS.map((i) => UNITS.filter((unit) => unit.includes(i)));

/** The digits an empty cell can take by its row, column and box. */
function digitsFor(cells: readonly number[], i: number): number[] {
  if (cells[i] !== 0) return [];
  let used = 0;
  for (const unit of UNITS_OF[i] as number[][])
    for (const j of unit) used |= 1 << (cells[j] as number);
  return LINE.map((n) => n + 1).filter((n) => !(used & (1 << n)));
}

/**
 * The cells that steps of one kind fill, each with its digit. A cell counts
 * once, also when it is the last one of both its row and its column.
 */
function openSteps(cells: readonly number[], kind: Kind): Map<number, number> {
  const open = new Map<number, number>();
  const can = CELLS.map((i) => digitsFor(cells, i));
  // The last cell of a unit has the one digit left, or none on a bad board.
  const fill = (i: number) => {
    const [n, other] = can[i] as number[];
    if (n !== undefined && other === undefined) open.set(i, n);
  };
  if (kind === 4) CELLS.forEach(fill);
  else if (kind === 1)
    for (const unit of UNITS) {
      const [i, other] = unit.filter((j) => cells[j] === 0);
      if (i !== undefined && other === undefined) fill(i);
    }
  else
    for (const unit of kind === 2 ? BOXES : LINES)
      for (let n = 1; n <= SIZE; n++) {
        const [i, other] = unit.filter((j) => can[j]?.includes(n));
        if (i !== undefined && other === undefined) open.set(i, n);
      }
  return open;
}

/**
 * Solve as a person does, always by the plainest step there is, with the kinds
 * up to `upTo` and never a guess: a finished board has no other solution. An
 * open step stays open until its cell is filled, so whether the board gets
 * finished hangs on no order. The list of steps can: a turned board may give
 * another one.
 */
export function ladder(
  data: unknown,
  upTo: Kind,
): { finished: boolean; steps: Step[] } {
  const steps: Step[] = [];
  if (levelProblem(data) !== undefined) return { finished: false, steps };
  const cells = [...(data as Sudoku6Data).givens.join("")].map((ch) =>
    ch === EMPTY ? 0 : Number(ch),
  );
  let k = 0;
  while (k < upTo) {
    const kind = KINDS[k] as Kind;
    const open = openSteps(cells, kind);
    const [first] = open;
    if (first === undefined) {
      k++;
      continue;
    }
    const [i, n] = first;
    cells[i] = n;
    steps.push({ kind, open: open.size });
    k = 0;
  }
  return { finished: !cells.includes(0), steps };
}
