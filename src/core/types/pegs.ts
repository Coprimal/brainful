import { z } from "zod";
import type { Level } from "../level.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./pegs-sim.ts";
import {
  boardOf,
  check,
  levelProblem,
  MAX_PEGS,
  MAX_SIDE,
} from "./pegs-sim.ts";
import { finish } from "./pegs-solve.ts";

export { direct } from "./pegs-solve.ts";

// The schema side of the pegs type (Last Peg). The rules live in pegs-sim.ts
// without zod. The zod bounds below only cap the work early; `levelProblem` is
// the authority and re-checks every bound.

export const schema = z
  .strictObject({
    rows: z.array(z.string().max(MAX_SIDE)).max(MAX_SIDE),
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

const Cell = z
  .int()
  .min(0)
  .max(MAX_SIDE * MAX_SIDE - 1);

/** The jumps as [from, to], cells counted row by row. */
export const submissionSchema = z.strictObject({
  moves: z.array(z.tuple([Cell, Cell])).max(MAX_PEGS - 1),
});

export const allowsTimeLimit = false;

export type PegsData = z.infer<typeof schema>;
export type PegsSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly pegs-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<PegsData, sim.PegsData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(boardOf(data.data), sub.data.moves);
}

/** A submission that solves the level, or null. */
export function solution(data: unknown): PegsSubmission | null {
  if (levelProblem(data)) return null;
  const b = boardOf(data as sim.PegsData);
  const way = finish(b, b.pegs);
  if (way === null || way === "unknown") return null;
  return { moves: way.map(({ from, to }) => [from, to]) };
}
