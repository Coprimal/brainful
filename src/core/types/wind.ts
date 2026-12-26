import { z } from "zod";
import type { Level } from "../level.ts";
import {
  checkRoom,
  isIdle,
  MAX_MOVES,
  MAX_SIDE,
  type RoomData,
  replayRoom,
  roomSeen,
  SOLVE_BUDGET,
  search,
} from "../room.ts";
import type { VerifyResult } from "./common.ts";
import { gameOf, levelProblem, parseCliff } from "./wind-sim.ts";

// The schema side of Glide. The rules live in wind-sim.ts, without zod, so the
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

export type WindData = z.infer<typeof schema>;
export type WindSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly the plain type of a room.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<WindData, RoomData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  const cliff = data.success ? parseCliff(data.data) : null;
  if (!cliff) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return checkRoom(gameOf(cliff), sub.data.moves);
}

/** The fewest moves to win, a glide being one; null when none do. */
export function solution(data: unknown): WindSubmission | null {
  const cliff = parseCliff(data);
  if (!cliff) return null;
  const game = gameOf(cliff);
  const r = search(game, game.start, SOLVE_BUDGET);
  return r.kind === "found" ? { moves: r.moves } : null;
}

/** An easy level: this short, with one glide. */
const DIRECT = { moves: 8, uses: 1 };

export function direct(data: unknown): boolean {
  const cliff = parseCliff(data);
  if (!cliff) return false;
  const game = gameOf(cliff);
  return search(game, game.start, SOLVE_BUDGET, DIRECT).kind === "found";
}

/** Whether it can be won without fans and wings. */
export function idle(data: unknown): boolean {
  const cliff = parseCliff(data);
  return cliff !== null && isIdle(gameOf(cliff, false));
}

/** How well the room can be seen; the air of a fan hides nothing. */
export function seen(data: unknown): "home" | "turned" | "lost" | "never" {
  const cliff = parseCliff(data);
  if (!cliff) return "never";
  const { start, flag, fans, still, gems } = cliff;
  const { states } = replayRoom(gameOf(cliff), solution(data)?.moves ?? "");
  return roomSeen(
    cliff,
    [],
    [start, flag, ...fans, ...still, ...gems],
    states.map((s) => s.at),
  );
}
