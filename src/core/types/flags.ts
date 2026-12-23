import { z } from "zod";
import type { Level } from "../level.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./flags-sim.ts";
import {
  check,
  levelProblem,
  MAX_QUESTIONS,
  OTHERS,
  direct as simDirect,
} from "./flags-sim.ts";

// The schema side of the flags type (Flags). The rules live in flags-sim.ts
// without zod, so the client view shares them without shipping zod. The zod
// bounds only cap the work early; `levelProblem` is the authority. It also
// guarantees that every question has one right answer, so there is no
// `unique`.

const Code = z.string().regex(/^[a-z]{2}$/);

export const schema = z
  .strictObject({
    show: z.enum(["name", "flag"]),
    questions: z
      .array(
        z.strictObject({ ask: Code, others: z.array(Code).length(OTHERS) }),
      )
      .max(MAX_QUESTIONS),
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

/** The country picked for each question, in the level's order. */
export const submissionSchema = z.strictObject({
  picks: z.array(Code).max(MAX_QUESTIONS),
});

export const allowsTimeLimit = true;
/** Knowing a flag is quick; looking it up is not. */
export const timed = ["medium", "hard"] as const;

export type FlagsData = z.infer<typeof schema>;
export type FlagsSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly flags-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<FlagsData, sim.FlagsData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(data.data, sub.data.picks);
}

/** The countries asked, in order, or null for a bad level. */
export function solution(data: unknown): FlagsSubmission | null {
  const d = schema.safeParse(data);
  return d.success ? { picks: d.data.questions.map((q) => q.ask) } : null;
}

/** An easy round asks well-known flags, none beside one that looks like it. */
export function direct(data: unknown): boolean {
  const d = schema.safeParse(data);
  return d.success && simDirect(d.data);
}
