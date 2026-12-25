import { z } from "zod";
import type { Level } from "../level.ts";
import {
  checkRoom,
  isIdle,
  MAX_MOVES,
  MAX_SIDE,
  playSeen,
  replayRoom,
  SOLVE_BUDGET,
  search,
} from "../room.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./sink-sim.ts";
import { gameOf, levelProblem, parseGround } from "./sink-sim.ts";

// The schema side of Soft Ground. The rules live in sink-sim.ts, without zod,
// so the client shares them without shipping it. The zod bounds only cap the
// work early; `levelProblem` checks everything.

const rows = z.array(z.string().max(MAX_SIDE)).min(1).max(MAX_SIDE);

export const schema = z
  .strictObject({ ground: rows, items: rows, soft: rows })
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

export type SinkData = z.infer<typeof schema>;
export type SinkSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly sink-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<SinkData, sim.SinkData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  const room = data.success ? parseGround(data.data) : null;
  if (!room) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return checkRoom(gameOf(room), sub.data.moves);
}

/** The fewest steps to win; null when none do. */
export function solution(data: unknown): SinkSubmission | null {
  const room = parseGround(data);
  if (!room) return null;
  const game = gameOf(room);
  const r = search(game, game.start, SOLVE_BUDGET);
  return r.kind === "found" ? { moves: r.moves } : null;
}

/** An easy level: one gem, this short, this many steps that sink a cell. */
const DIRECT = { moves: 8, uses: 2 };

export function direct(data: unknown): boolean {
  const room = parseGround(data);
  if (room?.gems.length !== 1) return false;
  const game = gameOf(room);
  return search(game, game.start, SOLVE_BUDGET, DIRECT).kind === "found";
}

/** Whether it can be won when nothing sinks. */
export function idle(data: unknown): boolean {
  const room = parseGround(data);
  return room !== null && isIdle(gameOf(room, false));
}

/** How well the shortest way can be followed, the soft cells at each height. */
export function seen(data: unknown): "home" | "turned" | "lost" | "never" {
  const room = parseGround(data);
  if (!room) return "never";
  const { states } = replayRoom(gameOf(room), solution(data)?.moves ?? "");
  return playSeen(
    room,
    states.map(({ at, high, left }) => ({
      ground: high,
      boxes: [],
      pieces: [at, room.flag, ...left, ...room.soft],
    })),
  );
}
