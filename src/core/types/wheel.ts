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
  WELL,
} from "../room.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./wheel-sim.ts";
import {
  gameOf,
  heightsOf,
  levelProblem,
  MAX_MIDDLE,
  MAX_WHEELS,
  onceOf,
  parseHall,
} from "./wheel-sim.ts";

// The schema side of Turntable. The rules live in wheel-sim.ts, without zod, so
// the client shares them without shipping it. The zod bounds only cap the work
// early; `levelProblem` checks everything.

const rows = z.array(z.string().max(MAX_SIDE)).min(1).max(MAX_SIDE);
const place = z.number().int().min(0).max(MAX_SIDE);

export const schema = z
  .strictObject({
    ground: rows,
    items: rows,
    wheels: z
      .array(
        z.strictObject({
          x: place,
          y: place,
          middle: z.number().int().min(0).max(MAX_MIDDLE),
          arms: z.string().max(4),
        }),
      )
      .min(1)
      .max(MAX_WHEELS),
  })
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

export type WheelData = z.infer<typeof schema>;
export type WheelSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly wheel-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<WheelData, sim.WheelData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  const hall = data.success ? parseHall(data.data) : null;
  if (!hall) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return checkRoom(gameOf(hall), sub.data.moves);
}

/** The fewest moves to win, a quarter turn being one; null when none do. */
export function solution(data: unknown): WheelSubmission | null {
  const hall = parseHall(data);
  if (!hall) return null;
  const game = gameOf(hall);
  const r = search(game, game.start, SOLVE_BUDGET);
  return r.kind === "found" ? { moves: r.moves } : null;
}

/** An easy level: this short, with all its turns at one point of the way. */
const DIRECT = { moves: 8, uses: 3 };

export function direct(data: unknown): boolean {
  const hall = parseHall(data);
  if (!hall) return false;
  const game = onceOf(hall);
  return search(game, game.start, SOLVE_BUDGET, DIRECT).kind === "found";
}

/** Whether it can be won without a turn. */
export function idle(data: unknown): boolean {
  const hall = parseHall(data);
  return hall !== null && isIdle(gameOf(hall, false));
}

/** How well the shortest way can be followed, the turntables in every place. */
export function seen(data: unknown): "home" | "turned" | "lost" | "never" {
  const hall = parseHall(data);
  if (!hall) return "never";
  const { states } = replayRoom(gameOf(hall), solution(data)?.moves ?? "");
  return playSeen(
    hall,
    states.map(({ at, turns, left }) => {
      const ground = heightsOf(hall, turns);
      const parts = hall.wheels.flatMap((w) => [w.cell, ...w.arms]);
      return {
        ground,
        boxes: [],
        pieces: [
          at,
          hall.flag,
          ...left,
          ...parts.filter((cell) => ground[cell] !== WELL),
        ],
      };
    }),
  );
}
