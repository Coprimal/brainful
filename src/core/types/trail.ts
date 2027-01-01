import { z } from "zod";
import type { Level } from "../level.ts";
import { type Exam, turnCell, turnEdge, turnSize } from "../vary.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./trail-sim.ts";
import { check, levelProblem, MAX_SIDE } from "./trail-sim.ts";

import { solve } from "./trail-solve.ts";

export { rate } from "./trail-rate.ts";
export { another, direct, unique } from "./trail-solve.ts";

// The schema side of the trail type. The rules live in trail-sim.ts without
// zod; `levelProblem` and `check` stay the authority.

const Side = z.int().min(3).max(MAX_SIDE);
const Coord = z
  .int()
  .min(0)
  .max(MAX_SIDE - 1);

export const schema = z
  .strictObject({
    w: Side,
    h: Side,
    clues: z
      .array(z.strictObject({ x: Coord, y: Coord, n: z.int().min(1).max(64) }))
      .min(2)
      .max(64),
    walls: z
      .array(z.strictObject({ x: Coord, y: Coord, side: z.enum(["r", "d"]) }))
      .max(128)
      .optional(),
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  })
  // Neither list has an order of its own, and no walls are an empty list: the
  // same board always comes out the same, so a second one can be told by its
  // text (canonical.ts).
  .transform(
    ({ clues, walls = [], ...sides }): sim.TrailData => ({
      ...sides,
      clues: [...clues].sort((a, b) => a.n - b.n),
      walls: [...walls].sort(
        (a, b) => a.y - b.y || a.x - b.x || (a.side < b.side ? -1 : 1),
      ),
    }),
  );

// Each step is [x, y]; whether it is on this board is checked in check.
export const submissionSchema = z.strictObject({
  path: z.array(z.tuple([Coord, Coord])).max(MAX_SIDE * MAX_SIDE),
});

export const allowsTimeLimit = true;
export const creatable = true;
export const englishName = "Trail";

export type TrailData = z.infer<typeof schema>;
export type TrailSubmission = z.infer<typeof submissionSchema>;

// The shape must stay exactly trail-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<z.input<typeof schema>, sim.TrailData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(data.data, sub.data.path);
}

/** A submission that solves the level, or null. */
export function solution(data: unknown): TrailSubmission | null {
  const path = solve(data);
  return path ? { path } : null;
}

export const exam: Exam = {
  seconds: [60, 80, 120],
  vary(data, turn) {
    const d = data as sim.TrailData;
    const [w, h] = turnSize(d.w, d.h, turn);
    return {
      w,
      h,
      clues: d.clues.map((c) => ({ ...c, ...turnCell(c, d.w, d.h, turn) })),
      ...(d.walls && {
        walls: d.walls.map((e) => turnEdge(e, d.w, d.h, turn).edge),
      }),
    };
  },
};
