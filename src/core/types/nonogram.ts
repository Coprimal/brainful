import { z } from "zod";
import type { Level } from "../level.ts";
import { type Exam, turnSize } from "../vary.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./nonogram-sim.ts";
import { check, levelProblem, MAX_SIZE, MIN_SIZE } from "./nonogram-sim.ts";

import { solve, solveLine } from "./nonogram-solve.ts";

export { rate } from "./nonogram-rate.ts";
export { another, unique } from "./nonogram-solve.ts";

// The schema side of the nonogram type (Pixel). The rules themselves (a
// line's runs, the check) live in nonogram-sim.ts without zod, so the
// client view shares them without shipping zod.
//
// The zod bounds below only cap the work early; `levelProblem` (sizes,
// clue counts, runs, fit, totals) and `check` (the grid's shape for this
// level's `w` and `h`) are the authority and re-check every bound. Whether
// the clues have exactly one solution is the `unique` hook's job
// (nonogram-solve.ts), run by `levels:check` only, never by verify.

export { MAX_SIZE, MIN_SIZE } from "./nonogram-sim.ts";

// At most 8 runs fit a line of 15 (runs of 1 and gaps).
const Clues = z
  .array(z.array(z.int().min(1).max(MAX_SIZE)).max(Math.ceil(MAX_SIZE / 2)))
  .max(MAX_SIZE);

export const schema = z
  .strictObject({
    w: z.int().min(MIN_SIZE).max(MAX_SIZE),
    h: z.int().min(MIN_SIZE).max(MAX_SIZE),
    rows: Clues,
    cols: Clues,
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

// The filled grid as rows of `#` and `.`; whether they fit this level is
// checked in check.
export const submissionSchema = z.strictObject({
  grid: z.array(z.string().max(MAX_SIZE)).max(MAX_SIZE),
});

export const allowsTimeLimit = false;
export const creatable = true;
export const englishName = "Pixel";

export type NonogramData = z.infer<typeof schema>;
export type NonogramSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly nonogram-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<NonogramData, sim.NonogramData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(data.data, sub.data.grid);
}

/** A submission that solves the level, or null. */
export function solution(data: unknown): NonogramSubmission | null {
  const grid = solve(data);
  return grid ? { grid } : null;
}

/** Line by line also fills larger boards, which take too long to be easy. */
const DIRECT_SIZE = 5;

/**
 * Solves each row and column by itself, over and over, until nothing changes:
 * the `passes` over all lines that filled a cell or ruled one out, and the
 * cells still `open` then. `clash` when a line can no longer show its numbers.
 * `tried` is a cell (row by row) that is filled or ruled out before.
 */
export function byLines(
  { w, h, rows, cols }: NonogramData,
  tried?: { cell: number; filled: boolean },
): { passes: number; open: number; clash: boolean } {
  const cells = new Array<number>(w * h).fill(-1);
  if (tried) cells[tried.cell] = tried.filled ? 1 : 0;
  const lines = [
    ...rows.map((clue, y) => ({
      clue,
      at: Array.from({ length: w }, (_, x) => y * w + x),
    })),
    ...cols.map((clue, x) => ({
      clue,
      at: Array.from({ length: h }, (_, y) => y * w + x),
    })),
  ];
  let passes = 0;
  let clash = false;
  for (let changed = true; changed && !clash; ) {
    changed = false;
    for (const { clue, at } of lines) {
      const solved = solveLine(
        at.map((i) => cells[i]),
        clue,
      );
      if (!solved) {
        clash = true;
        break;
      }
      for (const [k, v] of solved.entries()) {
        if (cells[at[k]] === v) continue;
        cells[at[k]] = v;
        changed = true;
      }
    }
    if (changed) passes++;
  }
  return { passes, open: cells.filter((v) => v === -1).length, clash };
}

/** A small board that the lines fill one by one. */
export function direct(data: unknown): boolean {
  if (levelProblem(data) !== undefined) return false;
  const d = data as NonogramData;
  if (d.w > DIRECT_SIZE || d.h > DIRECT_SIZE) return false;
  const { open, clash } = byLines(d);
  return open === 0 && !clash;
}

/** Each clue read from its line's other end. */
const backwards = (clues: readonly number[][]): number[][] =>
  clues.map((runs) => [...runs].reverse());

export const exam: Exam = {
  seconds: [170, 460, 800],
  vary(data, turn) {
    const d = data as NonogramData;
    const [w, h] = turnSize(d.w, d.h, turn);
    let [rows, cols] = turn & 1 ? [d.cols, d.rows] : [d.rows, d.cols];
    if (turn & 2) [rows, cols] = [backwards(rows), [...cols].reverse()];
    if (turn & 4) [rows, cols] = [[...rows].reverse(), backwards(cols)];
    return { w, h, rows, cols };
  },
};
