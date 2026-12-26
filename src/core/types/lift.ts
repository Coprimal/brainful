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
import {
  floorOf,
  gameOf,
  levelProblem,
  type LiftData as Plain,
  parseHall,
} from "./lift-sim.ts";

// The schema side of Lifts. The rules live in lift-sim.ts, without zod, so the
// client shares them without shipping it. The zod bounds only cap the work
// early; `levelProblem` checks everything.

const rows = z.array(z.string().max(MAX_SIDE)).min(1).max(MAX_SIDE);

export const schema = z
  .strictObject({ ground: rows, items: rows, up: z.int().min(1).max(2) })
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

export type LiftData = z.infer<typeof schema>;
export type LiftSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly the plain type of the rules.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<LiftData, Plain>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  const hall = data.success ? parseHall(data.data) : null;
  if (!hall) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return checkRoom(gameOf(hall), sub.data.moves);
}

/** The fewest moves to win, or null when none do. */
export function solution(data: unknown): LiftSubmission | null {
  const hall = parseHall(data);
  if (!hall) return null;
  const game = gameOf(hall);
  const way = search(game, game.start, SOLVE_BUDGET);
  return way.kind === "found" ? { moves: way.moves } : null;
}

/** An easy level: this short, with one step or push onto a plate. */
const DIRECT = { moves: 8, uses: 1 };

export function direct(data: unknown): boolean {
  const hall = parseHall(data);
  if (!hall) return false;
  const game = gameOf(hall);
  return search(game, game.start, SOLVE_BUDGET, DIRECT).kind === "found";
}

/** Whether it can be won with the lifts always down. */
export function idle(data: unknown): boolean {
  const hall = parseHall(data);
  return hall !== null && isIdle(gameOf(hall, false));
}

/** How well the shortest way can be followed, the lifts where they are. */
export function seen(data: unknown): "home" | "turned" | "lost" | "never" {
  const hall = parseHall(data);
  if (!hall) return "never";
  const { states } = replayRoom(gameOf(hall), solution(data)?.moves ?? "");
  const works = hall.pairs.flatMap(({ plate, lifts }) => [plate, ...lifts]);
  return playSeen(
    hall,
    states.map((state) => ({
      ground: floorOf(hall, state),
      boxes: state.crates,
      pieces: [state.at, hall.flag, ...works],
      // One with another on it is seen by its sides only.
      parts: state.crates.flatMap((b, n) =>
        state.crates.some((o) => o.cell === b.cell && o.z > b.z) ? [] : [n],
      ),
    })),
  );
}
