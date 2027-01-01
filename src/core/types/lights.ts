import { z } from "zod";
import type { Level } from "../level.ts";
import { type Exam, turnRows, turnSize } from "../vary.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./lights-sim.ts";
import {
  check,
  levelProblem,
  lit,
  MAX_COLS,
  MAX_ROWS,
  MAX_TAPS,
  reach,
  tap,
} from "./lights-sim.ts";

import { solve, unique } from "./lights-solve.ts";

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

/** For each lantern, whether it is not yet as in the picture. */
export function wrongOf(d: LightsData): boolean[] {
  const target = lit(d.target);
  return lit(d.start).map((on, i) => on !== target[i]);
}

/** How many more lanterns a tap on each cell brings right than wrong. */
export const gainsOf = (d: LightsData, wrong: readonly boolean[]): number[] =>
  wrong.map((_, i) =>
    reach(d.w, d.h, i).reduce((sum, c) => sum + (wrong[c] ? 1 : -1), 0),
  );

/** A tap is plain to see when so many more lanterns come right than wrong. */
const PLAIN_GAIN = 3;

/**
 * Whether plain steps lead to the picture: tap where the most lanterns come
 * right. Where several taps are equally good, each of them must be right.
 */
export function plainly(d: LightsData): boolean {
  const left = new Set(solve(d)?.map(([x, y]) => y * d.w + x));
  let wrong = wrongOf(d);
  while (wrong.includes(true)) {
    const gains = gainsOf(d, wrong);
    const most = Math.max(...gains);
    const best = gains.flatMap((gain, i) => (gain === most ? i : []));
    if (most < PLAIN_GAIN || !best.every((i) => left.has(i))) return false;
    const i = best[0] as number;
    left.delete(i);
    wrong = tap(wrong, d.w, d.h, i);
  }
  return true;
}

/** The most taps of an easy level. */
const EASY_TAPS = 3;

/** Whether a few plain steps (see `plainly`) are all it takes. */
export function direct(data: unknown): boolean {
  if (levelProblem(data) !== undefined) return false;
  const d = data as LightsData;
  const taps = solve(d);
  return (
    taps !== null &&
    taps.length <= EASY_TAPS &&
    unique(d) === "unique" &&
    plainly(d)
  );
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
