import { z } from "zod";
import type { Level } from "../level.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./mines-sim.ts";
import {
  check,
  levelProblem,
  MAX_MINES,
  MAX_SIZE,
  MIN_SIZE,
  mineCells,
} from "./mines-sim.ts";

export { direct, unique } from "./mines-solve.ts";

// The schema side of the mines type (Minesweeper). The rules live in
// mines-sim.ts without zod; `levelProblem` and `check` stay the authority.

const Cell = z
  .int()
  .min(0)
  .max(MAX_SIZE * MAX_SIZE - 1);

export const schema = z
  .strictObject({
    rows: z
      .array(
        z
          .string()
          .max(MAX_SIZE)
          .regex(/^[.*]+$/),
      )
      .min(MIN_SIZE)
      .max(MAX_SIZE),
    start: Cell,
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

export const submissionSchema = z.strictObject({
  mines: z.array(Cell).max(MAX_MINES),
});

export const allowsTimeLimit = false;

export type MinesData = z.infer<typeof schema>;
export type MinesSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly mines-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<MinesData, sim.MinesData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(data.data, sub.data.mines);
}

/** A submission that solves the level, or null. */
export function solution(data: unknown): MinesSubmission | null {
  return levelProblem(data) ? null : { mines: mineCells(data as MinesData) };
}
