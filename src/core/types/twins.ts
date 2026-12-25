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
import { gameOf, levelProblem, parseStage } from "./twins-sim.ts";

// The schema side of Twins. The rules live in twins-sim.ts, without zod, so the
// client shares them without shipping it. The zod bounds only cap the work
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
    .regex(/^[UDLR]*$/),
});

export const allowsTimeLimit = false;

export type TwinsData = z.infer<typeof schema>;
export type TwinsSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly the plain type of a room.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<TwinsData, RoomData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  const stage = data.success ? parseStage(data.data) : null;
  if (!stage) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return checkRoom(gameOf(stage), sub.data.moves);
}

/** The fewest presses to win; null when none do. */
export function solution(data: unknown): TwinsSubmission | null {
  const stage = parseStage(data);
  if (!stage) return null;
  const game = gameOf(stage);
  const r = search(game, game.start, SOLVE_BUDGET);
  return r.kind === "found" ? { moves: r.moves } : null;
}

/** An easy level: this short, with one climb onto a head. */
const DIRECT = { moves: 8, uses: 1 };

export function direct(data: unknown): boolean {
  const stage = parseStage(data);
  if (!stage) return false;
  const game = gameOf(stage);
  return search(game, game.start, SOLVE_BUDGET, DIRECT).kind === "found";
}

/** Whether it can be won without ever standing on a head. */
export function idle(data: unknown): boolean {
  const stage = parseStage(data);
  if (!stage) return false;
  const game = gameOf(stage);
  // All start on the floor: without a climb nobody ever stands on a head.
  return isIdle({
    ...game,
    moves: (s) => game.moves(s).filter((m) => !m.isUse),
  });
}

/** How well the shortest way can be followed, all walkers and flags. */
export function seen(data: unknown): "home" | "turned" | "lost" | "never" {
  const stage = parseStage(data);
  if (!stage) return "never";
  const { states } = replayRoom(gameOf(stage), solution(data)?.moves ?? "");
  return playSeen(
    stage,
    states.map(({ walkers }) => ({
      ground: stage.ground,
      boxes: [],
      pieces: [...walkers.map((o) => o.cell), ...stage.flags],
    })),
  );
}
