import { z } from "zod";
import type { Level } from "../level.ts";
import {
  checkRoom,
  isIdle,
  MAX_MOVES,
  MAX_SIDE,
  playSeen,
  replayRoom,
  type Sight,
  SOLVE_BUDGET,
  search,
} from "../room.ts";
import type * as sim from "./combo-sim.ts";
import {
  gameOf,
  type Hall,
  hallOf,
  levelProblem,
  MAX_LONG,
  MAX_MIDDLE,
  MAX_RAILS,
  MAX_UP,
  MAX_WATER,
  MAX_WHEELS,
  mechanicsOf,
  type State,
  WAYS,
} from "./combo-sim.ts";
import type { VerifyResult } from "./common.ts";

// The schema side of Challenge Rooms. The rules live in combo-sim.ts, without
// zod, so the client shares them without shipping it. The zod bounds only cap
// the work early; `levelProblem` checks everything.

const rows = z.array(z.string().max(MAX_SIDE)).min(1).max(MAX_SIDE);
const place = z.number().int().min(0).max(MAX_SIDE);

export const schema = z
  .strictObject({
    ground: rows,
    items: rows,
    soft: rows.optional(),
    water: z.number().int().min(0).max(MAX_WATER).optional(),
    up: z.number().int().min(1).max(MAX_UP).optional(),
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
      .max(MAX_RAILS)
      .optional(),
    wheels: z
      .array(
        z.strictObject({
          x: place,
          y: place,
          middle: z.number().int().min(0).max(MAX_MIDDLE),
          arms: z.string().max(4),
        }),
      )
      .max(MAX_WHEELS)
      .optional(),
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

export const submissionSchema = z.strictObject({
  moves: z
    .string()
    .max(MAX_MOVES)
    .regex(/^[UDLRudlr1-9]*$/),
});

export const allowsTimeLimit = false;

export type ComboData = z.infer<typeof schema>;
export type ComboSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly combo-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<ComboData, sim.ComboData>] = [true];
void sameShapes;

/** The room of a level, or null when `data` is none. */
const parseHall = (data: unknown): Hall | null =>
  levelProblem(data) === undefined ? hallOf(data as ComboData) : null;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return checkRoom(gameOf(hallOf(data.data)), sub.data.moves);
}

/** The fewest moves to win, a tap being one; null when none do. */
export function solution(data: unknown): ComboSubmission | null {
  const hall = parseHall(data);
  if (!hall) return null;
  const game = gameOf(hall);
  const r = search(game, game.start, SOLVE_BUDGET);
  return r.kind === "found" ? { moves: r.moves } : null;
}

/** An easy level: this short, with this many moves that use a mechanic. */
const DIRECT = { moves: 10, uses: 3 };

export function direct(data: unknown): boolean {
  const hall = parseHall(data);
  if (!hall) return false;
  const game = gameOf(hall);
  return search(game, game.start, SOLVE_BUDGET, DIRECT).kind === "found";
}

/** Whether it can be won without some one of its mechanics. */
export function idle(data: unknown): boolean {
  const hall = parseHall(data);
  return (
    hall !== null &&
    mechanicsOf(data as ComboData).some((m) => isIdle(gameOf(hall, m)))
  );
}

/** What always shows: flags, valves, fans, springs, plates and lifts. */
const FIXED = "F012W^>v<pqPQ";

/**
 * What must be seen in `state`. In water one swims, so its cells are as high as
 * it stands, and a box all under it hides nothing and need not show itself.
 */
function sightOf({ items }: Hall, state: State): Sight {
  const { floor, water } = state;
  const boxes = state.boxes.filter((b) => b.z >= water);
  return {
    ground: floor.map((z) => Math.max(z, water)),
    boxes,
    pieces: [
      ...state.walkers.map((o) => o.cell),
      ...state.left,
      ...items.flatMap((c, i) => (FIXED.includes(c) ? [i] : [])),
    ],
    // One with another on it is seen by its sides only.
    parts: boxes.flatMap((b, n) =>
      boxes.some((o) => o.cell === b.cell && o.z > b.z) ? [] : [n],
    ),
  };
}

/** How well the shortest way can be followed, everything where it is then. */
export function seen(data: unknown): "home" | "turned" | "lost" | "never" {
  const hall = parseHall(data);
  if (!hall) return "never";
  const { states } = replayRoom(gameOf(hall), solution(data)?.moves ?? "");
  return playSeen(
    hall,
    states.map((state) => sightOf(hall, state)),
  );
}
