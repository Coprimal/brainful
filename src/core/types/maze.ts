import { z } from "zod";
import type { Level } from "../level.ts";
import { type Exam, relabel, TURNS, turnRows } from "../vary.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./maze-sim.ts";
import {
  check,
  DOORS,
  KEYS,
  levelProblem,
  MAX_CLOCK,
  MAX_COLS,
  MAX_ENTRIES,
  MAX_MOVES,
  MAX_ROWS,
  parseMaze,
  shortestWalk,
} from "./maze-sim.ts";

export { rate } from "./maze-rate.ts";

// The schema side of the maze type (Maze). The rules themselves (the map
// parser, the level guard with its reachability search, one step, the
// replay) live in maze-sim.ts without zod, so the client view shares them
// without shipping zod. The zod bounds below only cap the work early;
// `levelProblem` is the authority and re-checks every bound.

export { KEYS, MAX_COLS, MAX_MOVES, MAX_ROWS } from "./maze-sim.ts";

const stepNo = z.number().int().min(1).max(MAX_CLOCK);

export const schema = z
  .strictObject({
    rows: z.array(z.string().max(MAX_COLS)).min(1).max(MAX_ROWS),
    // No default: the stored text of a level without a clock must not change.
    clock: z
      .array(
        z.union([
          z.strictObject({ until: stepNo }),
          z.strictObject({ from: stepNo }),
          z.strictObject({ set: z.number().int().min(0).max(MAX_CLOCK) }),
        ]),
      )
      .min(1)
      .max(MAX_ENTRIES)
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
    .regex(/^[UDLR]*$/),
});

export const allowsTimeLimit = true;
export const creatable = true;
export const englishName = "Maze";

export type MazeData = z.infer<typeof schema>;
export type MazeSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly maze-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<MazeData, sim.MazeData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  // The schema has already run the guard; parseMaze runs it once more
  // (a few thousand states, more with a clock) and builds the maze.
  const maze = parseMaze(data.data);
  if (!maze) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(maze, sub.data.moves);
}

/** A submission that solves the level (a shortest walk), or null. */
export function solution(data: unknown): MazeSubmission | null {
  const maze = parseMaze(data);
  const moves = maze && shortestWalk(maze);
  return moves === null ? null : { moves };
}

/** Whether a level with a clock can be solved without its hourglasses. */
export function idle(data: unknown): boolean {
  const maze = parseMaze(data);
  if (!maze || !(data as MazeData).clock) return false;
  return shortestWalk({ ...maze, set: maze.set.map(() => -1) }) !== null;
}

export const exam: Exam = {
  seconds: [45, 45, 50],
  // A map may be wider than high, so not each one still fits on its side.
  // One with a clock has no turns, so no test has it: its seconds are unknown.
  turns(data) {
    const { rows, clock } = data as MazeData;
    if (clock) return [];
    const fits = rows.length <= MAX_COLS && rows[0].length <= MAX_ROWS;
    return TURNS.filter((turn) => fits || !(turn & 1));
  },
  vary(data, turn, shuffled) {
    const keys = shuffled([...KEYS]);
    const doors = keys.map((k) => k.toUpperCase());
    const recolor = relabel([...KEYS, ...DOORS], [...keys, ...doors]);
    const maze = data as MazeData;
    return { ...maze, rows: turnRows(maze.rows, turn).map(recolor) };
  },
};
