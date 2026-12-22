import { z } from "zod";
import type { Level } from "../level.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./sums-sim.ts";
import {
  check,
  findsOf,
  levelProblem,
  MAX_FINDS,
  MAX_SIDE,
  MAX_TARGET,
  MIN_SIDE,
} from "./sums-sim.ts";

export { direct } from "./sums-sim.ts";

// The schema side of the sums type (Sum Hunt). The rules live in sums-sim.ts
// without zod, so the client view shares them without shipping zod. The zod
// bounds below only cap the work early; `levelProblem` is the authority and
// re-checks every bound. There is no `unique`: the full set of rectangles is
// the only answer by definition.

export const schema = z
  .strictObject({
    rows: z.array(z.string().max(MAX_SIDE)).min(MIN_SIDE).max(MAX_SIDE),
    target: z.int().min(1).max(MAX_TARGET),
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

const At = z
  .int()
  .min(0)
  .max(MAX_SIDE - 1);
const Side = z.int().min(1).max(MAX_SIDE);

/** The rectangles found, in any order. */
export const submissionSchema = z.strictObject({
  rects: z
    .array(z.strictObject({ x: At, y: At, w: Side, h: Side }))
    .max(MAX_FINDS),
});

export const allowsTimeLimit = false;

export type SumsData = z.infer<typeof schema>;
export type SumsSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly sums-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<SumsData, sim.SumsData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(data.data, sub.data.rects);
}

/** Every rectangle with the sum: the submission that solves the level. */
export function solution(data: unknown): SumsSubmission | null {
  if (levelProblem(data)) return null;
  return { rects: findsOf(data as sim.SumsData) };
}
