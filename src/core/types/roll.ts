import { z } from "zod";
import type { Level } from "../level.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./roll-sim.ts";
import {
  check,
  levelProblem,
  MAX_MOVES,
  MAX_SIDE,
  parseBoard,
  startOf,
} from "./roll-sim.ts";
import { solve } from "./roll-solve.ts";

// The schema side of the roll type (Rolling Die). The rules themselves (the
// map parser, the level guard, one roll, the replay) live in roll-sim.ts and
// the search in roll-solve.ts, both without zod, so the client view shares
// them without shipping zod. The zod bounds below only cap the work early;
// `levelProblem` is the authority and re-checks every bound.

export { direct } from "./roll-solve.ts";

export const schema = z
  .strictObject({
    rows: z.array(z.string().max(MAX_SIDE)).min(1).max(MAX_SIDE),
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

export type RollData = z.infer<typeof schema>;
export type RollSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly roll-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<RollData, sim.RollData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  const board = data.success ? parseBoard(data.data) : null;
  if (!board) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(board, sub.data.moves);
}

/** The fewest rolls that solve the level, or null when nothing does. */
export function solution(data: unknown): RollSubmission | null {
  const board = parseBoard(data);
  const moves = board && solve(board, startOf(board));
  return moves === null ? null : { moves };
}
