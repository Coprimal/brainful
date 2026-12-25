import { z } from "zod";
import type { Level } from "../level.ts";
import type * as sim from "./chess-sim.ts";
import {
  boardOf,
  levelProblem,
  MAX_MOVES,
  MAX_SIDE,
  type Move,
} from "./chess-sim.ts";
import {
  answered,
  begin,
  best,
  check,
  keys,
  mateIn,
  moved,
  movesLeft,
} from "./chess-solve.ts";
import type { VerifyResult } from "./common.ts";

export { direct } from "./chess-solve.ts";

// The schema side of the chess type (Checkmate). The rules live in
// chess-sim.ts without zod. The zod bounds below only cap the work early;
// `levelProblem` is the authority and re-checks every bound.

export const schema = z
  .strictObject({
    rows: z.array(z.string().max(MAX_SIDE)).max(MAX_SIDE),
    moves: z.int().min(1).max(MAX_MOVES),
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

const Square = z
  .int()
  .min(0)
  .max(MAX_SIDE * MAX_SIDE - 1);

/** White's moves as [from, to], squares counted row by row. */
export const submissionSchema = z.strictObject({
  moves: z.array(z.tuple([Square, Square])).max(MAX_MOVES),
});

export const allowsTimeLimit = false;

export type ChessData = z.infer<typeof schema>;
export type ChessSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly chess-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<ChessData, sim.ChessData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(boardOf(data.data), sub.data.moves);
}

/** A submission that solves the level, or null. */
export function solution(data: unknown): ChessSubmission | null {
  if (levelProblem(data)) return null;
  const b = boardOf(data as sim.ChessData);
  const moves: Move[] = [];
  let play = begin(b);
  while (play.state === "open") {
    const step = best(b, play.cells, movesLeft(b, play.line));
    if (!step) return null;
    moves.push([step.from, step.to]);
    play = answered(b, moved(b, play, step));
  }
  return play.state === "mate"
    ? { moves: moves.map(([from, to]) => [from, to]) }
    : null;
}

/** Whether a single first move forces mate in the moves the level gives. */
export function unique(
  data: unknown,
): "unique" | "none" | "multiple" | "unknown" {
  if (levelProblem(data)) return "none";
  const b = boardOf(data as sim.ChessData);
  const found = keys(b, b.start, b.limit);
  if (found === "unknown") return "unknown";
  if (found.length === 0) return "none";
  return found.length === 1 ? "unique" : "multiple";
}

/** Mate can be forced in fewer moves than the level says. */
export function idle(data: unknown): boolean {
  if (levelProblem(data)) return false;
  const b = boardOf(data as sim.ChessData);
  return b.limit > 1 && mateIn(b, b.start, b.limit - 1) !== null;
}
