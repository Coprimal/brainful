import { z } from "zod";
import type { Level } from "../level.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./shadow-sim.ts";
import {
  check,
  levelProblem,
  MAX_HEIGHT,
  MAX_SIDE,
  MIN_SIDE,
  parseBoard,
  rowsOf,
  startOf,
} from "./shadow-sim.ts";
import { fewest, isPlain, nearest } from "./shadow-solve.ts";

// The schema side of Shadows. The rules live in shadow-sim.ts and the search in
// shadow-solve.ts, both without zod, so the client shares them without shipping
// it. The zod bounds only cap the work early; `levelProblem` re-checks them.

const rows = z.array(z.string().max(MAX_SIDE)).min(MIN_SIDE).max(MAX_SIDE);
const line = z
  .array(z.int().min(1).max(MAX_HEIGHT))
  .min(MIN_SIDE)
  .max(MAX_SIDE);

export const schema = z
  .strictObject({ plan: rows, front: line, side: line })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

export const submissionSchema = z.strictObject({ heights: rows });

export const allowsTimeLimit = false;

export type ShadowData = z.infer<typeof schema>;
export type ShadowSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly shadow-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<ShadowData, sim.ShadowData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  const board = data.success ? parseBoard(data.data) : null;
  if (!board) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(board, fewest(board), sub.data.heights);
}

/** A building with the fewest cubes; there is one for every valid level. */
export function solution(data: unknown): ShadowSubmission | null {
  const board = parseBoard(data);
  if (!board) return null;
  return { heights: rowsOf(board, nearest(board, startOf(board))) };
}

export function direct(data: unknown): boolean {
  const board = parseBoard(data);
  return board !== null && isPlain(board);
}
