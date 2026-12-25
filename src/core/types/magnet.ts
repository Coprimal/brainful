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
import { gameOf, levelProblem, parseHall } from "./magnet-sim.ts";

// The schema side of Magnet. The rules live in magnet-sim.ts, without zod, so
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
    .regex(/^[UDLRudlr]*$/),
});

export const allowsTimeLimit = false;

export type MagnetData = z.infer<typeof schema>;
export type MagnetSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly the plain type of a room.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<MagnetData, RoomData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  const hall = data.success ? parseHall(data.data) : null;
  if (!hall) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return checkRoom(gameOf(hall), sub.data.moves);
}

/** The fewest moves to win, a use of the magnet being one; null when none do. */
export function solution(data: unknown): MagnetSubmission | null {
  const hall = parseHall(data);
  if (!hall) return null;
  const game = gameOf(hall);
  const r = search(game, game.start, SOLVE_BUDGET);
  return r.kind === "found" ? { moves: r.moves } : null;
}

/** An easy level: this short, with one use of the magnet. */
const DIRECT = { moves: 8, uses: 1 };

export function direct(data: unknown): boolean {
  const hall = parseHall(data);
  if (!hall) return false;
  const game = gameOf(hall);
  return search(game, game.start, SOLVE_BUDGET, DIRECT).kind === "found";
}

/** Whether it can be won without the magnet. */
export function idle(data: unknown): boolean {
  const hall = parseHall(data);
  return hall !== null && isIdle(gameOf(hall, false));
}

/** How well the shortest way can be followed, the blocks in every place. */
export function seen(data: unknown): "home" | "turned" | "lost" | "never" {
  const hall = parseHall(data);
  if (!hall) return "never";
  const { states } = replayRoom(gameOf(hall), solution(data)?.moves ?? "");
  return playSeen(
    hall,
    states.map(({ at, blocks }) => ({
      ground: hall.ground,
      boxes: blocks,
      pieces: [at, hall.flag],
      // One with another on it is seen by its sides only.
      parts: blocks.flatMap((b, n) =>
        blocks.some((o) => o.cell === b.cell && o.z > b.z) ? [] : [n],
      ),
    })),
  );
}
