import { z } from "zod";
import type { Level } from "../level.ts";
import { type Exam, relabel, turnRows } from "../vary.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./gems-sim.ts";
import { check, levelProblem, MAX_N, MIN_N } from "./gems-sim.ts";

import { solve } from "./gems-solve.ts";

export { direct, unique } from "./gems-solve.ts";

// The schema side of the gems type. The rules live in gems-sim.ts without
// zod; `levelProblem` and `check` stay the authority.

const Coord = z
  .int()
  .min(0)
  .max(MAX_N - 1);

// A row's length depends on n, so the schema only bounds it; levelProblem
// compares it with n exactly.
const Row = z
  .string()
  .min(MIN_N)
  .max(MAX_N)
  .regex(/^[A-I]+$/);

export const schema = z
  .strictObject({
    n: z.int().min(MIN_N).max(MAX_N),
    regions: z.array(Row).min(MIN_N).max(MAX_N),
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

// Any number of gems up to MAX_N parses, and so does a cell outside a smaller
// board, so they reach check as "count".
export const submissionSchema = z.strictObject({
  gems: z.array(z.tuple([Coord, Coord])).max(MAX_N),
});

export const allowsTimeLimit = true;

export type GemsData = z.infer<typeof schema>;
export type GemsSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly gems-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<GemsData, sim.GemsData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(data.data, sub.data.gems);
}

/** A submission that solves the level, or null. */
export function solution(data: unknown): GemsSubmission | null {
  const gems = solve(data);
  return gems ? { gems } : null;
}

export const exam: Exam = {
  seconds: [290, 720, 1440],
  vary(data, turn, shuffled) {
    const { n, regions } = data as GemsData;
    const letters = [..."ABCDEFGHI"].slice(0, n);
    const rename = relabel(letters, shuffled(letters));
    return { n, regions: turnRows(regions, turn).map(rename) };
  },
};
