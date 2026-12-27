import { z } from "zod";
import type { Level } from "../level.ts";
import { type Exam, turnCell } from "../vary.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./stroke-sim.ts";
import {
  check,
  levelProblem,
  MAX_AT,
  MAX_DOTS,
  MAX_LINES,
  MAX_WALK,
} from "./stroke-sim.ts";
import { finish } from "./stroke-solve.ts";

export { rate } from "./stroke-rate.ts";
export { direct } from "./stroke-solve.ts";

// The schema side of the stroke type (One Stroke). The rules live in
// stroke-sim.ts without zod, so the client view shares them without shipping
// zod. The zod bounds below only cap the work early; `levelProblem` is the
// authority and re-checks every bound.

const At = z.int().min(0).max(MAX_AT);
const Index = z
  .int()
  .min(0)
  .max(MAX_DOTS - 1);

export const schema = z
  .strictObject({
    dots: z.array(z.strictObject({ x: At, y: At })).max(MAX_DOTS),
    lines: z.array(z.tuple([Index, Index])).max(MAX_LINES),
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

export const submissionSchema = z.strictObject({
  walk: z.array(Index).max(MAX_WALK),
});

export const allowsTimeLimit = true;

export type StrokeData = z.infer<typeof schema>;
export type StrokeSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly stroke-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<StrokeData, sim.StrokeData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(data.data, sub.data.walk);
}

/** A submission that solves the level, or null. */
export function solution(data: unknown): StrokeSubmission | null {
  const walk = levelProblem(data) ? null : finish(data as sim.StrokeData, []);
  return walk && { walk };
}

export const exam: Exam = {
  seconds: [45, 45, 45],
  // The view frames the figure and shows neither the order of the dots and
  // lines nor where on the grid they lie.
  look(data) {
    const { dots, lines } = data as StrokeData;
    const left = Math.min(...dots.map((p) => p.x));
    const top = Math.min(...dots.map((p) => p.y));
    const at = dots.map((p) => `${p.x - left},${p.y - top}`);
    return lines
      .map(([a, b]) => [at[a], at[b]].sort().join(" "))
      .sort()
      .join("; ");
  },
  vary(data, turn) {
    const { dots, lines } = data as StrokeData;
    const side = MAX_AT + 1;
    return { dots: dots.map((p) => turnCell(p, side, side, turn)), lines };
  },
};
