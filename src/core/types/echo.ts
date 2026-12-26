import { z } from "zod";
import type { Level } from "../level.ts";
import { MAX_SIDE } from "../room.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./echo-sim.ts";
import {
  isWon,
  levelProblem,
  MAX_SELVES,
  MAX_TICKS,
  parsePlace,
  replay,
} from "./echo-sim.ts";
import { solve } from "./echo-solve.ts";

// The schema side of Past Self. The rules live in echo-sim.ts, without zod, so
// the client shares them without shipping it. The zod bounds only cap the work
// early; `levelProblem` checks everything.

export const schema = z
  .strictObject({
    rows: z.array(z.string().max(MAX_SIDE)).min(1).max(MAX_SIDE),
    selves: z.literal([2, 3]),
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

export const submissionSchema = z.strictObject({
  moves: z
    .string()
    // Every tick of every self, and the ways back between them.
    .max(MAX_SELVES * (MAX_TICKS + 1) - 1)
    .regex(/^[UDLRWB]*$/),
});

export const allowsTimeLimit = false;

export type EchoData = z.infer<typeof schema>;
export type EchoSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly the plain type of echo-sim.ts.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<EchoData, sim.EchoData>] = [true];
void sameShapes;

/**
 * Only the end counts, as in every walking type: legal moves after reaching
 * the flag are fine if the play ends on it again.
 */
export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  const place = data.success ? parsePlace(data.data) : null;
  if (!place) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  const { play, isLegal } = replay(place, sub.data.moves);
  if (!isLegal) return { ok: false, reason: "illegal-move" };
  return isWon(place, play)
    ? { ok: true }
    : { ok: false, reason: "not-solved" };
}

/** A play whose last self needs the fewest ticks; null when nothing wins. */
export function solution(data: unknown): EchoSubmission | null {
  const place = parsePlace(data);
  const moves = place && solve(place);
  return moves === null ? null : { moves };
}

/** An easy level: the last self has this many ticks at most. */
const DIRECT_TICKS = 10;

/** One helper for one plate, and a short way for the last self. */
export function direct(data: unknown): boolean {
  const place = parsePlace(data);
  if (place?.selves !== 2) return false;
  if (place.cells.filter((c) => /[a-c]/.test(c)).length !== 1) return false;
  const last = solve(place)?.split("B").at(-1);
  return last !== undefined && last.length <= DIRECT_TICKS;
}

/** Whether one self fewer is enough. */
export function idle(data: unknown): boolean {
  const place = parsePlace(data);
  if (!place) return false;
  return solve({ ...place, selves: place.selves - 1 }) !== null;
}
