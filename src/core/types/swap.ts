import { z } from "zod";
import type { Level } from "../level.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./swap-sim.ts";
import {
  boardOf,
  check,
  EASY_MOVES,
  levelProblem,
  MAX_MOVES,
  MAX_SIDE,
  shortest,
} from "./swap-sim.ts";

// The schema side of the swap type (Trading Places). The rules live in
// swap-sim.ts without zod. The zod bounds below only cap the work early;
// `levelProblem` is the authority and re-checks every bound.

const Map7 = z.array(z.string().max(MAX_SIDE)).max(MAX_SIDE);

export const schema = z
  .strictObject({ rows: Map7, goal: Map7 })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

const Cell = z
  .int()
  .min(0)
  .max(MAX_SIDE * MAX_SIDE - 1);

/** The moves as [from, to], cells counted row by row. */
export const submissionSchema = z.strictObject({
  moves: z.array(z.tuple([Cell, Cell])).max(MAX_MOVES),
});

export const allowsTimeLimit = false;

export type SwapData = z.infer<typeof schema>;
export type SwapSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly swap-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<SwapData, sim.SwapData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(boardOf(data.data), sub.data.moves);
}

/** The fewest moves that solve the level, or null. */
export function solution(data: unknown): SwapSubmission | null {
  if (levelProblem(data)) return null;
  const b = boardOf(data as sim.SwapData);
  const way = shortest(b, b.start);
  return way && { moves: way.map(({ from, to }) => [from, to]) };
}

/** Easy: only a few moves away. */
export function direct(data: unknown): boolean {
  const way = solution(data);
  return way !== null && way.moves.length <= EASY_MOVES;
}
