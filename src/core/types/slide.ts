import { z } from "zod";
import type { Level } from "../level.ts";
import { type Exam, turnCell, turnGrid, turnSize } from "../vary.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./slide-sim.ts";
import {
  boardOf,
  check,
  levelProblem,
  MAX_MOVES,
  MAX_SIDE,
  MAX_TILE,
} from "./slide-sim.ts";
import { solve } from "./slide-solve.ts";

export { direct } from "./slide-solve.ts";

// The schema side of the slide type (Sliding Tiles). The rules live in
// slide-sim.ts without zod, so the client view shares them without shipping
// zod. The zod bounds below only cap the work early; `levelProblem` is the
// authority and re-checks every bound.

export const schema = z
  .strictObject({
    rows: z
      .array(z.array(z.int().min(0).max(MAX_TILE)).max(MAX_SIDE))
      .max(MAX_SIDE),
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

export const submissionSchema = z.strictObject({
  moves: z.array(z.int().min(1).max(MAX_TILE)).max(MAX_MOVES),
});

export const allowsTimeLimit = true;

/** The well mixed 4x3 and 4x4 boards take tens of minutes. */
export const superhard = true;

export type SlideData = z.infer<typeof schema>;
export type SlideSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly slide-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<SlideData, sim.SlideData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(data.data, sub.data.moves);
}

/** A submission that solves the level (not the shortest), or null. */
export function solution(data: unknown): SlideSubmission | null {
  if (levelProblem(data)) return null;
  const d = data as sim.SlideData;
  const moves = solve(boardOf(d), d.rows[0]?.length ?? 0);
  return moves && { moves };
}

export const exam: Exam = {
  seconds: [60, 60, 60],
  // Only these two keep the gap's place in the goal, the last cell.
  turns: () => [0, 1],
  vary(data, turn) {
    const { rows } = data as SlideData;
    const w = rows[0].length;
    const h = rows.length;
    const [across] = turnSize(w, h, turn);
    // A tile gets the number of the cell its own one in the goal goes to.
    const renumber = (tile: number) => {
      if (tile === 0) return 0;
      const own = { x: (tile - 1) % w, y: Math.floor((tile - 1) / w) };
      const { x, y } = turnCell(own, w, h, turn);
      return y * across + x + 1;
    };
    return { rows: turnGrid(rows, turn).map((row) => row.map(renumber)) };
  },
};
