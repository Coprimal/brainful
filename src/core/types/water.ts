import { z } from "zod";
import type { Level } from "../level.ts";
import {
  checkRoom,
  isIdle,
  MAX_MOVES,
  MAX_SIDE,
  replayRoom,
  roomSeen,
  SOLVE_BUDGET,
  search,
} from "../room.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./water-sim.ts";
import {
  gameOf,
  levelProblem,
  MAX_WATER,
  parsePool,
  valveOf,
} from "./water-sim.ts";

// The schema side of Water Level. The rules live in water-sim.ts, without zod,
// so the client shares them without shipping it. The zod bounds only cap the
// work early; `levelProblem` checks everything.

const rows = z.array(z.string().max(MAX_SIDE)).min(1).max(MAX_SIDE);

export const schema = z
  .strictObject({
    ground: rows,
    items: rows,
    water: z.number().int().min(0).max(MAX_WATER),
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

export const submissionSchema = z.strictObject({
  moves: z
    .string()
    .max(MAX_MOVES)
    .regex(/^[UDLRT]*$/),
});

export const allowsTimeLimit = false;

export type WaterData = z.infer<typeof schema>;
export type WaterSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly water-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<WaterData, sim.WaterData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  const pool = data.success ? parsePool(data.data) : null;
  if (!pool) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return checkRoom(gameOf(pool), sub.data.moves);
}

/** The fewest moves to win, a turn of a valve being one; null when none do. */
export function solution(data: unknown): WaterSubmission | null {
  const pool = parsePool(data);
  if (!pool) return null;
  const game = gameOf(pool);
  const r = search(game, game.start, SOLVE_BUDGET);
  return r.kind === "found" ? { moves: r.moves } : null;
}

/** An easy level: one turn of a valve, and the end this many moves away. */
const DIRECT = { moves: 12, uses: 1 };

export function direct(data: unknown): boolean {
  const pool = parsePool(data);
  if (!pool) return false;
  const game = gameOf(pool);
  return search(game, game.start, SOLVE_BUDGET, DIRECT).kind === "found";
}

/** Whether it can be won without turning a valve. */
export function idle(data: unknown): boolean {
  const pool = parsePool(data);
  return pool !== null && isIdle(gameOf(pool, false));
}

/** How well the room can be seen; the water does not hide what lies below. */
export function seen(data: unknown): "home" | "turned" | "lost" | "never" {
  const pool = parsePool(data);
  if (!pool) return "never";
  const pieces = pool.items.flatMap((c, i) =>
    c === "S" || c === "F" || c === "G" || valveOf(c) !== null ? [i] : [],
  );
  const { states } = replayRoom(gameOf(pool), solution(data)?.moves ?? "");
  return roomSeen(
    pool,
    [],
    pieces,
    states.map((s) => s.at),
  );
}
