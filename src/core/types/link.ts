import { z } from "zod";
import type { Level } from "../level.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./link-sim.ts";
import {
  check,
  levelProblem,
  MAX_PAIRS,
  MAX_SIDE,
  MIN_PAIRS,
  MIN_SIDE,
} from "./link-sim.ts";
import { solve } from "./link-solve.ts";

export { direct, unique } from "./link-solve.ts";

// The schema side of the link type (Color Pairs). The rules live in
// link-sim.ts without zod, so the client view shares them without shipping
// zod. The zod bounds below only cap the work early; `levelProblem` is the
// authority and re-checks every bound.

const Side = z.int().min(MIN_SIDE).max(MAX_SIDE);
const At = z
  .int()
  .min(0)
  .max(MAX_SIDE - 1);
const Dot = z.strictObject({ x: At, y: At });

export const schema = z
  .strictObject({
    w: Side,
    h: Side,
    pairs: z
      .array(z.strictObject({ a: Dot, b: Dot }))
      .min(MIN_PAIRS)
      .max(MAX_PAIRS),
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

/** The cells of each pair's line, from its `a` to its `b`. */
export const submissionSchema = z.strictObject({
  paths: z
    .array(z.array(z.tuple([At, At])).max(MAX_SIDE * MAX_SIDE))
    .max(MAX_PAIRS),
});

export const allowsTimeLimit = true;

export type LinkData = z.infer<typeof schema>;
export type LinkSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly link-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<LinkData, sim.LinkData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(data.data, sub.data.paths);
}

/** The lines that solve the level, or null when none are found. */
export function solution(data: unknown): LinkSubmission | null {
  if (levelProblem(data)) return null;
  const paths = solve(data as sim.LinkData);
  return paths && { paths };
}
