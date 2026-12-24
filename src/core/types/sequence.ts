import { z } from "zod";
import type { Level } from "../level.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./sequence-sim.ts";
import {
  answersOf,
  check,
  levelProblem,
  MAX_NUMBER,
  MAX_ROWS,
  MAX_SHOWN,
} from "./sequence-sim.ts";

export { direct, unique } from "./sequence-solve.ts";

// The schema side of the sequence type (Next Number). The rules live in
// sequence-sim.ts without zod, so the client view shares them without
// shipping zod. The zod bounds only cap the work early; `levelProblem` is the
// authority.

const Whole = z.int().min(0).max(MAX_NUMBER);

export const schema = z
  .strictObject({
    rows: z
      .array(
        z.strictObject({ shown: z.array(Whole).max(MAX_SHOWN), next: Whole }),
      )
      .max(MAX_ROWS),
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

/** The next number of each row. */
export const submissionSchema = z.strictObject({
  numbers: z.array(Whole).max(MAX_ROWS),
});

export const allowsTimeLimit = false;

export type SequenceData = z.infer<typeof schema>;
export type SequenceSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly sequence-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<SequenceData, sim.SequenceData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(data.data, sub.data.numbers);
}

/** The right numbers, or null for a bad level. */
export function solution(data: unknown): SequenceSubmission | null {
  if (levelProblem(data)) return null;
  return { numbers: answersOf(data as sim.SequenceData) };
}
