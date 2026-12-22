import { z } from "zod";
import type { Level } from "../level.ts";
import type * as sim from "./answer-sim.ts";
import {
  isAnswer,
  LINE_CHARS,
  levelProblem,
  MAX_ANSWER,
  MAX_LINE,
  MAX_LINES,
  MAX_TYPED,
} from "./answer-sim.ts";
import type { VerifyResult } from "./common.ts";

export { direct, unique } from "./answer-solve.ts";

// The schema side of the "answer" type (Mystery Number). The rules live in
// answer-sim.ts without zod, so the client view shares them without shipping
// zod. The zod bounds below only cap the work early; `levelProblem` is the
// authority and re-checks every bound.

export const schema = z
  .strictObject({
    lines: z.array(z.string().max(MAX_LINE).regex(LINE_CHARS)).max(MAX_LINES),
    answer: z.string().max(MAX_ANSWER),
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

/** The number as typed; spaces around it do not count. */
export const submissionSchema = z.strictObject({
  answer: z.string().max(MAX_TYPED),
});

export const allowsTimeLimit = false;

export type AnswerData = z.infer<typeof schema>;
export type AnswerSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly answer-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<AnswerData, sim.AnswerData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return isAnswer(data.data, sub.data.answer)
    ? { ok: true }
    : { ok: false, reason: "wrong" };
}

/** Stored in the level; `unique` proves that its lines give it. */
export function solution(data: unknown): AnswerSubmission | null {
  if (levelProblem(data)) return null;
  return { answer: (data as sim.AnswerData).answer };
}
