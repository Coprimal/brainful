import { z } from "zod";
import type { Level } from "../level.ts";
import type { VerifyResult } from "./common.ts";
import { solution, submissionSchema } from "./maze.ts";
import type * as sim from "./maze-sim.ts";
import {
  check,
  DIRS,
  levelProblem,
  MAX_CLOCK,
  MAX_COLS,
  MAX_ENTRIES,
  MAX_ROWS,
  type Maze,
  parseMaze,
  shortestWalk,
  startOf,
  stateKey,
  step,
} from "./maze-sim.ts";

// The schema side of the gates type (Timed Gates): a maze with a clock, whose
// gates shut or open at a step and whose hourglasses set the clock. The rules
// are maze's own (maze-sim.ts), and so is the answer, a walk to the exit. The
// zod bounds below only cap the work early; `levelProblem` is the authority.

export { solution, submissionSchema };

const stepNo = z.number().int().min(1).max(MAX_CLOCK);

export const schema = z
  .strictObject({
    rows: z.array(z.string().max(MAX_COLS)).min(1).max(MAX_ROWS),
    clock: z
      .array(
        z.union([
          z.strictObject({ until: stepNo }),
          z.strictObject({ from: stepNo }),
          z.strictObject({ set: z.number().int().min(0).max(MAX_CLOCK) }),
        ]),
      )
      .min(1)
      .max(MAX_ENTRIES),
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

export const allowsTimeLimit = false;

export type GatesData = z.infer<typeof schema>;

// The parsed shape must stay exactly maze-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<GatesData, sim.GatesData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  const maze = data.success ? parseMaze(data.data) : null;
  if (!maze) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(maze, sub.data.moves);
}

/** Whether it can be solved without its hourglasses. */
export function idle(data: unknown): boolean {
  const maze = parseMaze(data);
  if (!maze) return false;
  return shortestWalk({ ...maze, set: maze.set.map(() => -1) }) !== null;
}

/** The longest shortest walk of an easy level. */
const DIRECT_STEPS = 12;

/**
 * Whether one can walk to the exit without a guess: at most one gate and one
 * hourglass on the map, a short way, and no step that shuts one in for good.
 */
export function direct(data: unknown): boolean {
  const maze = parseMaze(data);
  if (!maze) return false;
  const count = (cells: number[]) => cells.filter((n) => n >= 0).length;
  if (count(maze.until) + count(maze.from) > 1) return false;
  if (count(maze.set) > 1) return false;
  const moves = shortestWalk(maze)?.length ?? 0;
  return moves <= DIRECT_STEPS && isNeverStuck(maze);
}

/** Whether every position one can get to still has a way to the exit. */
function isNeverStuck(maze: Maze): boolean {
  const start = startOf(maze);
  const states = [start];
  /** Each position's number, with those one step before it. */
  const before = new Map<number, number[]>([[stateKey(maze, start), []]]);
  const free = new Set<number>();
  // Both loops also walk what they add.
  for (const state of states) {
    const at = stateKey(maze, state);
    if (state.at === maze.exit) {
      free.add(at);
      continue;
    }
    for (const dir of DIRS) {
      const r = step(maze, state, dir);
      if (!("state" in r)) continue;
      const to = stateKey(maze, r.state);
      if (!before.has(to)) {
        before.set(to, []);
        states.push(r.state);
      }
      before.get(to)?.push(at);
    }
  }
  for (const at of free)
    for (const from of before.get(at) ?? []) free.add(from);
  return free.size === before.size;
}
