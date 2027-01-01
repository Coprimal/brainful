import { z } from "zod";
import type { Level } from "../level.ts";
import { type Exam, turnRows } from "../vary.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./push-sim.ts";
import {
  check,
  levelProblem,
  MAX_COLS,
  MAX_MOVES,
  MAX_ROWS,
  parseBoard,
  startOf,
} from "./push-sim.ts";
import { goesStraightHome, SOLVE_BUDGET, solve } from "./push-solve.ts";

// The schema side of the push type (Crates). The rules themselves (the map
// parser, the level guard, one step, the replay) live in push-sim.ts and the
// search in push-solve.ts, both without zod, so the client view shares them
// without shipping zod. The zod bounds below only cap the work early;
// `levelProblem` is the authority and re-checks every bound.

export { MAX_COLS, MAX_CRATES, MAX_MOVES, MAX_ROWS } from "./push-sim.ts";

export const schema = z
  .strictObject({
    rows: z.array(z.string().max(MAX_COLS)).min(1).max(MAX_ROWS),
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

export type PushData = z.infer<typeof schema>;
export type PushSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly push-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<PushData, sim.PushData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  // The schema has already run the guard; parseBoard runs it once more
  // (it only reads the map) and builds the board.
  const board = parseBoard(data.data);
  if (!board) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(board, sub.data.moves);
}

/**
 * A submission that solves the level (the fewest pushes), or null when there
 * is none or the search gives up.
 */
export function solution(data: unknown): PushSubmission | null {
  const board = parseBoard(data);
  if (!board) return null;
  const r = solve(board, startOf(board), SOLVE_BUDGET);
  return r.kind === "found" ? { moves: r.moves } : null;
}

/** The most crates of an easy level. */
const DIRECT_CRATES = 2;

/**
 * Whether no push has to be thought over: few crates, and whoever only brings
 * them nearer to the spots gets them home.
 */
export function direct(data: unknown): boolean {
  const board = parseBoard(data);
  return (
    board !== null &&
    board.crates.length <= DIRECT_CRATES &&
    goesStraightHome(board)
  );
}

export const exam: Exam = {
  seconds: [210, 530, 1060],
  vary: (data, turn) => ({ rows: turnRows((data as PushData).rows, turn) }),
};
