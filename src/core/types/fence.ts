import { z } from "zod";
import type { Level } from "../level.ts";
import { type Exam, turnRows } from "../vary.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./fence-sim.ts";
import { check, levelProblem, MAX_SIZE } from "./fence-sim.ts";
import { solve } from "./fence-solve.ts";

export { direct, unique } from "./fence-solve.ts";

// The schema side of the fence type (Loop). The rules live in fence-sim.ts
// without zod, so the client view shares them without shipping zod. The zod
// bounds below only cap the work early; `levelProblem` and `check` are the
// authority and re-check every bound.

const Rows = z
  .array(z.string().max(MAX_SIZE + 1))
  .min(1)
  .max(MAX_SIZE + 1);

export const schema = z.strictObject({ rows: Rows }).superRefine((d, ctx) => {
  const problem = levelProblem(d);
  if (problem) ctx.addIssue({ code: "custom", message: problem });
});

export const submissionSchema = z.strictObject({ h: Rows, v: Rows });

export const allowsTimeLimit = false;

export type FenceData = z.infer<typeof schema>;
export type FenceSubmission = z.infer<typeof submissionSchema>;

// The parsed shapes must stay exactly fence-sim's plain types.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [
  Same<FenceData, sim.FenceData>,
  Same<FenceSubmission, sim.FenceEdges>,
] = [true, true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(data.data, sub.data);
}

/** A submission that solves the level, or null. */
export function solution(data: unknown): FenceSubmission | null {
  return solve(data);
}

export const exam: Exam = {
  seconds: [150, 400, 600],
  vary: (data, turn) => ({ rows: turnRows((data as FenceData).rows, turn) }),
};
