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
  MAX_COLS,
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

export const schema = z
  .strictObject({
    rows: z.array(z.string().max(MAX_COLS)).min(1).max(MAX_ROWS),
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
  // (a few thousand states at most) and builds the maze.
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

export const exam: Exam = {
  seconds: [45, 90, 150],
  // A map may be wider than high, so not each one still fits on its side.
  turns(data) {
    const { rows } = data as MazeData;
    const fits = rows.length <= MAX_COLS && rows[0].length <= MAX_ROWS;
    return TURNS.filter((turn) => fits || !(turn & 1));
  },
  vary(data, turn, shuffled) {
    const keys = shuffled([...KEYS]);
    const doors = keys.map((k) => k.toUpperCase());
    const recolor = relabel([...KEYS, ...DOORS], [...keys, ...doors]);
    return { rows: turnRows((data as MazeData).rows, turn).map(recolor) };
  },
};
