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
import type { VerifyResult } from "./common.ts";
import { gameOf, levelProblem, parseYard } from "./rewind-sim.ts";

// The schema side of Rewind. The rules live in rewind-sim.ts, without zod, so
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
    .regex(/^[UDLR12]*$/),
});

export const allowsTimeLimit = false;

export type RewindData = z.infer<typeof schema>;
export type RewindSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly the plain type of a room.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<RewindData, RoomData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  const yard = data.success ? parseYard(data.data) : null;
  if (!yard) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return checkRoom(gameOf(yard), sub.data.moves);
}

/** The fewest moves to win, a crate sent back being one; null when none do. */
export function solution(data: unknown): RewindSubmission | null {
  const yard = parseYard(data);
  if (!yard) return null;
  const game = gameOf(yard);
  const r = search(game, game.start, SOLVE_BUDGET);
  return r.kind === "found" ? { moves: r.moves } : null;
}

/** An easy level: this short, with one crate sent back. */
const DIRECT = { moves: 8, uses: 1 };

export function direct(data: unknown): boolean {
  const yard = parseYard(data);
  if (!yard) return false;
  const game = gameOf(yard);
  return search(game, game.start, SOLVE_BUDGET, DIRECT).kind === "found";
}

/** Whether it can be won without sending a crate back. */
export function idle(data: unknown): boolean {
  const yard = parseYard(data);
  return yard !== null && isIdle(gameOf(yard, false));
}

/** How well the shortest way can be followed, the crates in every place. */
export function seen(data: unknown): "home" | "turned" | "lost" | "never" {
  const yard = parseYard(data);
  if (!yard) return "never";
  const { states } = replayRoom(gameOf(yard), solution(data)?.moves ?? "");
  return playSeen(
    yard,
    states.map(({ at, crates }) => ({
      ground: yard.ground,
      boxes: crates,
      pieces: [at, yard.flag],
      // One with another on it is seen by its sides only.
      parts: crates.flatMap((b, n) =>
        crates.some((o) => o.cell === b.cell && o.z > b.z) ? [] : [n],
      ),
    })),
  );
}
