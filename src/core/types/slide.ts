import { z } from "zod";
import type { Level } from "../level.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./slide-sim.ts";
import {
  boardOf,
  check,
  levelProblem,
  MAX_MOVES,
  MAX_SIDE,
  MAX_TILE,
} from "./slide-sim.ts";
import { solve } from "./slide-solve.ts";

export { direct } from "./slide-solve.ts";

// The schema side of the slide type (Sliding Tiles). The rules live in
// slide-sim.ts without zod, so the client view shares them without shipping
// zod. The zod bounds below only cap the work early; `levelProblem` is the
// authority and re-checks every bound.

export const schema = z
  .strictObject({
    rows: z
      .array(z.array(z.int().min(0).max(MAX_TILE)).max(MAX_SIDE))
      .max(MAX_SIDE),
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

export const submissionSchema = z.strictObject({
  moves: z.array(z.int().min(1).max(MAX_TILE)).max(MAX_MOVES),
});

export const allowsTimeLimit = true;

export type SlideData = z.infer<typeof schema>;
export type SlideSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly slide-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<SlideData, sim.SlideData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(data.data, sub.data.moves);
}

/** A submission that solves the level (not the shortest), or null. */
export function solution(data: unknown): SlideSubmission | null {
  if (levelProblem(data)) return null;
  const d = data as sim.SlideData;
  const moves = solve(boardOf(d), d.rows[0]?.length ?? 0);
  return moves && { moves };
}
