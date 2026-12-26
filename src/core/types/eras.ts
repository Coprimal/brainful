import { z } from "zod";
import type { Level } from "../level.ts";
import {
  checkRoom,
  isIdle,
  MAX_MOVES,
  MAX_SIDE,
  SOLVE_BUDGET,
  search,
} from "../room.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./eras-sim.ts";
import { gameOf, levelProblem, parsePlace } from "./eras-sim.ts";

// The schema side of Then and Now. The rules live in eras-sim.ts, without zod,
// so the client shares them without shipping it. The zod bounds only cap the
// work early; `levelProblem` checks everything.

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
    .regex(/^[UDLRJ]*$/),
});

export const allowsTimeLimit = false;

export type ErasData = z.infer<typeof schema>;
export type ErasSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly the plain type of eras-sim.ts.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<ErasData, sim.ErasData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  const place = data.success ? parsePlace(data.data) : null;
  if (!place) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return checkRoom(gameOf(place), sub.data.moves);
}

/** The fewest moves to win, a jump being one; null when none is found. */
export function solution(data: unknown): ErasSubmission | null {
  const place = parsePlace(data);
  if (!place) return null;
  const game = gameOf(place);
  const r = search(game, game.start, SOLVE_BUDGET);
  return r.kind === "found" ? { moves: r.moves } : null;
}

/** An easy level: this short, with at most two pushes in the past. */
const DIRECT = { moves: 10, uses: 2 };

export function direct(data: unknown): boolean {
  const place = parsePlace(data);
  if (!place) return false;
  const game = gameOf(place);
  return search(game, game.start, SOLVE_BUDGET, DIRECT).kind === "found";
}

/** Whether it can be won without a push in the past. */
export function idle(data: unknown): boolean {
  const place = parsePlace(data);
  if (!place) return false;
  const game = gameOf(place);
  return isIdle({
    ...game,
    moves: (s) => game.moves(s).filter((m) => !m.isUse),
  });
}
