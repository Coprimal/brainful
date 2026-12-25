import { z } from "zod";
import type { Level } from "../level.ts";
import { MAX_PIECE_SIDE } from "../pieces.ts";
import { type Exam, turnRows, turnSize } from "../vary.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./mirror-sim.ts";
import {
  check,
  levelProblem,
  MAX_PIECES,
  MAX_SIDE,
  MIN_SIDE,
} from "./mirror-sim.ts";
import { complete } from "./mirror-solve.ts";

export { direct } from "./mirror-solve.ts";

// The schema side of the mirror type (Symmetry). The rules live in
// mirror-sim.ts without zod, so the client view shares them without shipping
// zod. The zod bounds below only cap the work early; `levelProblem` is the
// authority and re-checks every bound.

const Side = z.int().min(MIN_SIDE).max(MAX_SIDE);

export const schema = z
  .strictObject({
    w: Side,
    h: Side,
    pieces: z
      .array(z.array(z.string().max(MAX_PIECE_SIDE)).max(MAX_PIECE_SIDE))
      .max(MAX_PIECES),
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

const At = z
  .int()
  .min(0)
  .max(MAX_SIDE - 1);

/** One place per piece, in the level's order. */
export const submissionSchema = z.strictObject({
  place: z
    .array(z.strictObject({ rot: z.int().min(0).max(3), x: At, y: At }))
    .max(MAX_PIECES),
});

export const allowsTimeLimit = false;

export type MirrorData = z.infer<typeof schema>;
export type MirrorSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly mirror-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<MirrorData, sim.MirrorData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(data.data, sub.data.place);
}

/** A submission that solves the level (there may be others), or null. */
export function solution(data: unknown): MirrorSubmission | null {
  if (levelProblem(data)) return null;
  const place = complete(data as sim.MirrorData, []);
  return Array.isArray(place) ? { place } : null;
}

export const exam: Exam = {
  seconds: [90, 120, 210],
  vary(data, turn, shuffled) {
    const d = data as MirrorData;
    const [w, h] = turnSize(d.w, d.h, turn);
    const pieces = shuffled(d.pieces).map((piece) => turnRows(piece, turn));
    return { w, h, pieces };
  },
};
