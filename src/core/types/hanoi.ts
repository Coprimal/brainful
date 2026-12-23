import { z } from "zod";
import type { Level } from "../level.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./hanoi-sim.ts";
import {
  check,
  EASY_MOVES,
  levelProblem,
  MAX_DISCS,
  MAX_MOVES,
  PEGS,
  shortest,
} from "./hanoi-sim.ts";

// The schema side of the hanoi type (Tower of Hanoi). The rules live in
// hanoi-sim.ts without zod. The zod bounds below only cap the work early;
// `levelProblem` is the authority and re-checks every bound.

export const schema = z
  .strictObject({
    start: z.string().max(MAX_DISCS),
    goal: z.string().max(MAX_DISCS),
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

const Peg = z
  .int()
  .min(0)
  .max(PEGS - 1);

/** The moves as [from, to], pegs counted from the left. */
export const submissionSchema = z.strictObject({
  moves: z.array(z.tuple([Peg, Peg])).max(MAX_MOVES),
});

export const allowsTimeLimit = false;

export type HanoiData = z.infer<typeof schema>;
export type HanoiSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly hanoi-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<HanoiData, sim.HanoiData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(data.data, sub.data.moves);
}

/** A submission that solves the level in the fewest moves, or null. */
export function solution(data: unknown): HanoiSubmission | null {
  if (levelProblem(data)) return null;
  const { start, goal } = data as sim.HanoiData;
  return { moves: shortest(start, goal).map(([from, to]) => [from, to]) };
}

/** Easy: few enough moves to see the whole way. */
export function direct(data: unknown): boolean {
  const way = solution(data);
  return way !== null && way.moves.length <= EASY_MOVES;
}
