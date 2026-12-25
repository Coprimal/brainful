import { z } from "zod";
import type { Level } from "../level.ts";
import { type Exam, turnSize } from "../vary.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./nonogram-sim.ts";
import { check, levelProblem, MAX_SIZE, MIN_SIZE } from "./nonogram-sim.ts";

import { solve } from "./nonogram-solve.ts";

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
