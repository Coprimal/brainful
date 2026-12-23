import { z } from "zod";
import type { Level } from "../level.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./pyramid-sim.ts";
import {
  check,
  levelProblem,
  MAX_BLOCKS,
  MAX_TARGET,
  MAX_TARGETS,
  PLACES,
} from "./pyramid-sim.ts";
import { complete } from "./pyramid-solve.ts";

export { direct } from "./pyramid-solve.ts";

// The schema side of the pyramid type (Number Pyramid). The rules live in
// pyramid-sim.ts without zod, so the client view shares them without shipping
// zod. The zod bounds below only cap the work early; `levelProblem` is the
// authority and re-checks every bound.

export const schema = z
  .strictObject({
    blocks: z.array(z.string().max(2)).max(MAX_BLOCKS),
    targets: z.array(z.int().min(1).max(MAX_TARGET)).max(MAX_TARGETS),
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

const Index = z
  .int()
  .min(0)
  .max(MAX_BLOCKS - 1);

/** Per target, the blocks of its row by index, in order. */
export const submissionSchema = z.strictObject({
  rows: z.array(z.array(Index).max(PLACES)).max(MAX_TARGETS),
});

export const allowsTimeLimit = true;

export type PyramidData = z.infer<typeof schema>;
export type PyramidSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly pyramid-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<PyramidData, sim.PyramidData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(data.data, sub.data.rows);
}

/** A submission that solves the level (there may be others), or null. */
export function solution(data: unknown): PyramidSubmission | null {
  if (levelProblem(data)) return null;
  const rows = complete(data as sim.PyramidData, []);
  return rows && { rows };
}
