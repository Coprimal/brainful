import { z } from "zod";
import type { Level } from "../level.ts";
import { type Exam, relabel, turnRows } from "../vary.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./sudoku6-sim.ts";
import { check, EMPTY, levelProblem, SIZE } from "./sudoku6-sim.ts";

import { ladder, solve } from "./sudoku6-solve.ts";

export { unique } from "./sudoku6-solve.ts";

// The schema side of the sudoku6 type. The rules live in sudoku6-sim.ts
// without zod; `levelProblem` and `check` stay the authority.

// One row: 6 chars, each a digit 1-6 or `.` (empty).
const Row = z.string().regex(/^[1-6.]{6}$/);
const Grid = z.array(Row).length(SIZE);

export const schema = z.strictObject({ givens: Grid }).superRefine((d, ctx) => {
  const problem = levelProblem(d);
  if (problem) ctx.addIssue({ code: "custom", message: problem });
});

// Empty cells (`.`) parse, so an unfinished grid reaches check as "not-full".
export const submissionSchema = z.strictObject({ grid: Grid });

export const allowsTimeLimit = true;

export type Sudoku6Data = z.infer<typeof schema>;
export type Sudoku6Submission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly sudoku6-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<Sudoku6Data, sim.Sudoku6Data>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(data.data, sub.data.grid);
}

/** A submission that solves the level, or null. */
export function solution(data: unknown): Sudoku6Submission | null {
  const grid = solve(data);
  return grid ? { grid } : null;
}

/** The fewest digits an easy level gives. */
const EASY_GIVENS = 18;

/**
 * Easy: last cells and one box at a time fill it, and enough is given. The
 * steps alone say little: the hand-made hard level, of 11 givens, has no others.
 */
export function direct(data: unknown): boolean {
  if (!ladder(data, 2).finished) return false;
  const given = [...(data as Sudoku6Data).givens.join("")];
  return given.filter((ch) => ch !== EMPTY).length >= EASY_GIVENS;
}

export const exam: Exam = {
  seconds: [190, 380, 570],
  // Never on its side: the boxes are 3 wide and 2 high.
  turns: () => [0, 2, 4, 6],
  vary(data, turn, shuffled) {
    const digits = [..."123456"];
    const renumber = relabel(digits, shuffled(digits));
    return {
      givens: turnRows((data as Sudoku6Data).givens, turn).map(renumber),
    };
  },
};
