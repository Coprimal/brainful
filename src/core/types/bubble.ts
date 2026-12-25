import { z } from "zod";
import type { Level } from "../level.ts";
import {
  checkRoom,
  isIdle,
  MAX_MOVES,
  MAX_SIDE,
  playSeen,
  type RoomData,
  replayRoom,
  SOLVE_BUDGET,
  search,
} from "../room.ts";
import { gameOf, levelProblem, parseLoft } from "./bubble-sim.ts";
import type { VerifyResult } from "./common.ts";

// The schema side of Bubbles. The rules live in bubble-sim.ts, without zod, so
// the client shares them without shipping it. The zod bounds only cap the work
// early; `levelProblem` checks everything.

const rows = z.array(z.string().max(MAX_SIDE)).min(1).max(MAX_SIDE);

export const schema = z
  .strictObject({ ground: rows, items: rows })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

export const submissionSchema = z.strictObject({
  moves: z
    .string()
    .max(MAX_MOVES)
    .regex(/^[UDLR1-3]*$/),
});

export const allowsTimeLimit = false;

export type BubbleData = z.infer<typeof schema>;
export type BubbleSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly the plain type of a room.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<BubbleData, RoomData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  const loft = data.success ? parseLoft(data.data) : null;
  if (!loft) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return checkRoom(gameOf(loft), sub.data.moves);
}

/** The fewest moves to win, a bubble that comes or pops being one; null when none do. */
export function solution(data: unknown): BubbleSubmission | null {
  const loft = parseLoft(data);
  if (!loft) return null;
  const game = gameOf(loft);
  const r = search(game, game.start, SOLVE_BUDGET);
  return r.kind === "found" ? { moves: r.moves } : null;
}

/** An easy level: this short, with one tap on a crate. */
const DIRECT = { moves: 8, uses: 1 };

export function direct(data: unknown): boolean {
  const loft = parseLoft(data);
  if (!loft) return false;
  const game = gameOf(loft);
  return search(game, game.start, SOLVE_BUDGET, DIRECT).kind === "found";
}

/** Whether it can be won without a bubble. */
export function idle(data: unknown): boolean {
  const loft = parseLoft(data);
  return loft !== null && isIdle(gameOf(loft, false));
}

/** How well the shortest way can be followed, the crates in every place. */
export function seen(data: unknown): "home" | "turned" | "lost" | "never" {
  const loft = parseLoft(data);
  if (!loft) return "never";
  const { states } = replayRoom(gameOf(loft), solution(data)?.moves ?? "");
  return playSeen(
    loft,
    states.map(({ at, crates }) => ({
      ground: loft.ground,
      boxes: crates,
      pieces: [at, loft.flag],
      // One with another on it is seen by its sides only.
      parts: crates.flatMap((b, n) =>
        crates.some((o) => o.cell === b.cell && o.z > b.z) ? [] : [n],
      ),
    })),
  );
}
