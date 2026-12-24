import { z } from "zod";
import type { Level } from "../level.ts";
import { type Exam, mirrors } from "../vary.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./scales-sim.ts";
import {
  check,
  levelProblem,
  MAX_FIXED,
  MAX_POOL,
  MAX_SCALES,
  MAX_WEIGHT,
} from "./scales-sim.ts";
import { complete } from "./scales-solve.ts";

export { direct } from "./scales-solve.ts";

// The schema side of the scales type (Weights). The rules live in
// scales-sim.ts without zod, so the client view shares them without shipping
// zod. The zod bounds below only cap the work early; `levelProblem` is the
// authority and re-checks every bound.

const Weights = (most: number) =>
  z.array(z.int().min(1).max(MAX_WEIGHT)).max(most);

export const schema = z
  .strictObject({
    scales: z
      .array(
        z.strictObject({ left: Weights(MAX_FIXED), right: Weights(MAX_FIXED) }),
      )
      .max(MAX_SCALES),
    pool: Weights(MAX_POOL),
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

/** One spot per loose weight, in the level's order. */
export const submissionSchema = z.strictObject({
  place: z
    .array(
      z.strictObject({
        scale: z
          .int()
          .min(0)
          .max(MAX_SCALES - 1),
        pan: z.enum(["L", "R"]),
      }),
    )
    .max(MAX_POOL),
});

export const allowsTimeLimit = true;

export type ScalesData = z.infer<typeof schema>;
export type ScalesSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly scales-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<ScalesData, sim.ScalesData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(data.data, sub.data.place);
}

/** A submission that solves the level (there may be others), or null. */
export function solution(data: unknown): ScalesSubmission | null {
  if (levelProblem(data)) return null;
  const place = complete(data as sim.ScalesData, []);
  return Array.isArray(place) ? { place } : null;
}

export const exam: Exam = {
  seconds: [60, 180, 300],
  // As it is, or with the two pans of every scale swapped.
  turns: () => [0, 2],
  vary(data, turn, shuffled) {
    const { scales, pool } = data as ScalesData;
    return {
      scales: shuffled(scales).map(({ left, right }) =>
        mirrors(turn) ? { left: right, right: left } : { left, right },
      ),
      pool: shuffled(pool),
    };
  },
};
