import { z } from "zod";
import type { Level } from "../level.ts";
import {
  check,
  isEasy,
  levelProblem,
  MAX_MOVES,
  MAX_SIDE,
  type PictureData,
  shortest,
} from "../picture.ts";
import type { VerifyResult } from "./common.ts";
import { boardOf } from "./twist-sim.ts";

// The schema side of the twist type (Turning Blocks). The rules live in
// twist-sim.ts and picture.ts without zod. The zod bounds below only cap the work early;
// `levelProblem` is the authority and re-checks every bound.

const Rows = z.array(z.string().max(MAX_SIDE)).max(MAX_SIDE);

export const schema = z
  .strictObject({ rows: Rows, goal: Rows })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

/** The turns: the row and column of a block's upper left cell, `+` clockwise,
 * `-` back. */
export const submissionSchema = z.strictObject({
  moves: z.array(z.string().regex(/^[0-2]{2}[+-]$/)).max(MAX_MOVES),
});

export const allowsTimeLimit = false;

export type TwistData = z.infer<typeof schema>;
export type TwistSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly picture.ts's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<TwistData, PictureData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(boardOf(data.data), sub.data.moves);
}

/** The fewest turns that solve the level, or null. */
export function solution(data: unknown): TwistSubmission | null {
  if (levelProblem(data)) return null;
  const b = boardOf(data as PictureData);
  const moves = shortest(b, b.start);
  return moves && { moves };
}

/** Easy: a turn or two away, and the turn that puts the most cells right is
 * always a good one. */
export const direct = (data: unknown): boolean =>
  !levelProblem(data) && isEasy(boardOf(data as PictureData));
