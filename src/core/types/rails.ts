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
import type * as sim from "./rails-sim.ts";
import {
  blocksOf,
  gameOf,
  levelProblem,
  MAX_LONG,
  MAX_RAILS,
  parseYard,
  WAYS,
} from "./rails-sim.ts";

// The schema side of On Rails. The rules live in rails-sim.ts, without zod, so
// the client shares them without shipping it. The zod bounds only cap the work
// early; `levelProblem` checks everything.

const rows = z.array(z.string().max(MAX_SIDE)).min(1).max(MAX_SIDE);
const place = z.number().int().min(0).max(MAX_SIDE);

export const schema = z
  .strictObject({
    ground: rows,
    items: rows,
    rails: z
      .array(
        z.strictObject({
          x: place,
          y: place,
          z: place,
          dir: z.enum(WAYS),
          len: z.number().int().min(1).max(MAX_LONG),
        }),
      )
      .min(1)
      .max(MAX_RAILS),
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

export const submissionSchema = z.strictObject({
  moves: z
    .string()
    .max(MAX_MOVES)
    .regex(/^[UDLR1-5]*$/),
});

export const allowsTimeLimit = false;

export type RailsData = z.infer<typeof schema>;
export type RailsSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly rails-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<RailsData, sim.RailsData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  const yard = data.success ? parseYard(data.data) : null;
  if (!yard) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return checkRoom(gameOf(yard), sub.data.moves);
}

/** The fewest moves to win, a tap on a block being one; null when none do. */
export function solution(data: unknown): RailsSubmission | null {
  const yard = parseYard(data);
  if (!yard) return null;
  const game = gameOf(yard);
  const r = search(game, game.start, SOLVE_BUDGET);
  return r.kind === "found" ? { moves: r.moves } : null;
}

/** An easy level: this short, with one tap on a block. */
const DIRECT = { moves: 8, uses: 1 };

export function direct(data: unknown): boolean {
  const yard = parseYard(data);
  if (!yard) return false;
  const game = gameOf(yard);
  return search(game, game.start, SOLVE_BUDGET, DIRECT).kind === "found";
}

/** Whether it can be won without moving a block. */
export function idle(data: unknown): boolean {
  const yard = parseYard(data);
  return yard !== null && isIdle(gameOf(yard, false));
}

/** How well the shortest way can be followed, the blocks in every place. */
export function seen(data: unknown): "home" | "turned" | "lost" | "never" {
  const yard = parseYard(data);
  if (!yard) return "never";
  const { states } = replayRoom(gameOf(yard), solution(data)?.moves ?? "");
  return playSeen(
    yard,
    states.map(({ at, gone, left }) => ({
      ground: yard.ground,
      boxes: blocksOf(yard, gone),
      pieces: [at, yard.flag, ...left],
      parts: [...yard.rails.keys()],
    })),
  );
}
