import { z } from "zod";
import type { Level } from "../level.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./jump-sim.ts";
import {
  check,
  isEasy,
  levelProblem,
  MAX_MOVES,
  MAX_SIDE,
  parseBoard,
  solve,
} from "./jump-sim.ts";

// The schema side of the jump type (Leaps). The rules live in jump-sim.ts
// without zod, so the client view shares them without shipping zod. The zod
// bounds below only cap the work early; `levelProblem` is the authority and
// re-checks every bound.

const Side = z
  .number()
  .int()
  .min(0)
  .max(MAX_SIDE - 1);

export const schema = z
  .strictObject({
    rows: z.array(z.string().max(MAX_SIDE)).max(MAX_SIDE),
    start: z.tuple([Side, Side]),
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

export const submissionSchema = z.strictObject({
  moves: z
    .string()
    .max(MAX_MOVES)
    .regex(/^[UDLR]*$/),
});

export const allowsTimeLimit = false;

export type JumpData = z.infer<typeof schema>;
export type JumpSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly jump-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<JumpData, sim.JumpData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  const board = data.success ? parseBoard(data.data) : null;
  if (!board) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(board, sub.data.moves);
}

/** The fewest leaps that solve the level, or null when nothing does. */
export function solution(data: unknown): JumpSubmission | null {
  const board = parseBoard(data);
  const moves = board && solve(board, board.start);
  return moves === null ? null : { moves };
}

/** Easy: a few leaps, and no cell the piece can get to is a trap. */
export function direct(data: unknown): boolean {
  const board = parseBoard(data);
  return board !== null && isEasy(board);
}
