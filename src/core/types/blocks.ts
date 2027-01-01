import { z } from "zod";
import type { Level } from "../level.ts";
import { type Exam, turnCell, turnSize } from "../vary.ts";
import type * as sim from "./blocks-sim.ts";
import {
  check,
  levelProblem,
  MAX_CELLS,
  MAX_SIDE,
  MIN_SIDE,
} from "./blocks-sim.ts";
import { solve } from "./blocks-solve.ts";
import type { VerifyResult } from "./common.ts";

export { direct, unique } from "./blocks-solve.ts";

// The schema side of the blocks type. The rules live in blocks-sim.ts
// without zod; `levelProblem` and `check` stay the authority.

const Coord = z
  .int()
  .min(0)
  .max(MAX_SIDE - 1);

// Bounds depend on w and h, so the schema only bounds them by the largest
// board; levelProblem compares them with w and h exactly.
export const schema = z
  .strictObject({
    w: z.int().min(MIN_SIDE).max(MAX_SIDE),
    h: z.int().min(MIN_SIDE).max(MAX_SIDE),
    clues: z
      .array(
        z.strictObject({
          x: Coord,
          y: Coord,
          n: z.int().min(1).max(MAX_CELLS),
        }),
      )
      .min(1)
      .max(MAX_CELLS),
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

// A rect that parses can still stick out of a smaller board; it reaches check
// as "out-of-board".
export const submissionSchema = z.strictObject({
  rects: z
    .array(
      z.strictObject({
        x: Coord,
        y: Coord,
        w: z.int().min(1).max(MAX_SIDE),
        h: z.int().min(1).max(MAX_SIDE),
      }),
    )
    .max(MAX_CELLS),
});

// No blocks level may set a time limit (levels:check rejects one).
export const allowsTimeLimit = false;

export type BlocksData = z.infer<typeof schema>;
export type BlocksSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly blocks-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<BlocksData, sim.BlocksData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(data.data, sub.data.rects);
}

/** A submission that solves the level, or null. */
export function solution(data: unknown): BlocksSubmission | null {
  const rects = solve(data);
  return rects ? { rects } : null;
}

export const exam: Exam = {
  seconds: [90, 90, 120],
  vary(data, turn) {
    const d = data as BlocksData;
    const [w, h] = turnSize(d.w, d.h, turn);
    const clues = d.clues.map((c) => ({
      ...c,
      ...turnCell(c, d.w, d.h, turn),
    }));
    return { w, h, clues };
  },
};
