import { z } from "zod";
import type { Level } from "../level.ts";
import { type Exam, turnRows, turnSize } from "../vary.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./lights-sim.ts";
import {
  check,
  levelProblem,
  MAX_COLS,
  MAX_ROWS,
  MAX_TAPS,
} from "./lights-sim.ts";

import { solve } from "./lights-solve.ts";

export { unique } from "./lights-solve.ts";

// The schema side of the lights type (Lanterns). The rules themselves (one
// tap, the replay, the check) live in lights-sim.ts without zod, so the
// client view shares them without shipping zod.
//
// The zod bounds below only cap the work early; `levelProblem` (the level)
// and `check` (each tap on the board, `maxTaps`) are the authority and
// re-check every bound.

export { MAX_COLS, MAX_ROWS, MAX_TAPS } from "./lights-sim.ts";

const Rows = z.array(z.string().max(MAX_COLS)).min(1).max(MAX_ROWS);

export const schema = z
  .strictObject({
    w: z.int().min(1).max(MAX_COLS),
    h: z.int().min(1).max(MAX_ROWS),
    start: Rows,
    target: Rows,
    maxTaps: z.int().min(1).max(MAX_TAPS).optional(),
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

// Each tap is [x, y]; whether it is on this level's board is checked in check.
const X = z
  .int()
  .min(0)
  .max(MAX_COLS - 1);
const Y = z
  .int()
  .min(0)
  .max(MAX_ROWS - 1);
export const submissionSchema = z.strictObject({
  taps: z.array(z.tuple([X, Y])).max(MAX_TAPS),
});

export const allowsTimeLimit = true;

export type LightsData = z.infer<typeof schema>;
export type LightsSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly lights-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<LightsData, sim.LightsData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(data.data, sub.data.taps);
}

/** A submission that solves the level, or null. */
export function solution(data: unknown): LightsSubmission | null {
  const taps = solve(data);
  return taps ? { taps } : null;
}

export const exam: Exam = {
  seconds: [100, 240, 390],
  vary(data, turn) {
    const d = data as LightsData;
    const [w, h] = turnSize(d.w, d.h, turn);
    const start = turnRows(d.start, turn);
    return { ...d, w, h, start, target: turnRows(d.target, turn) };
  },
};
