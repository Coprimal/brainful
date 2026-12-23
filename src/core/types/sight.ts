import { z } from "zod";
import type { Level } from "../level.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./sight-sim.ts";
import {
  check,
  levelProblem,
  MAX_SHAPES,
  MAX_SIZE,
  MIN_SHAPES,
  MIN_SIZE,
} from "./sight-sim.ts";
import { solve } from "./sight-solve.ts";

export { direct, unique } from "./sight-solve.ts";

// The schema side of the sight type (Lines of Sight). The rules live in
// sight-sim.ts without zod; `levelProblem` and `check` stay the authority.

const Line = z.string().regex(/^[abc.]{3,5}$/);
const Rows = z.array(Line).min(MIN_SIZE).max(MAX_SIZE);

export const schema = z
  .strictObject({
    n: z.int().min(MIN_SIZE).max(MAX_SIZE),
    shapes: z.int().min(MIN_SHAPES).max(MAX_SHAPES),
    top: Line,
    right: Line,
    bottom: Line,
    left: Line,
    givens: Rows.optional(),
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

export const submissionSchema = z.strictObject({ rows: Rows });

export const allowsTimeLimit = false;

export type SightData = z.infer<typeof schema>;
export type SightSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly sight-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<SightData, sim.SightData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(data.data, sub.data.rows);
}

/** A submission that solves the level, or null. */
export function solution(data: unknown): SightSubmission | null {
  const rows = solve(data);
  return rows ? { rows } : null;
}
