import { z } from "zod";
import type { Level } from "../level.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./recall-sim.ts";
import {
  check,
  levelProblem,
  MAX_ROUNDS,
  MAX_SIZE,
  MAX_TAPS,
  direct as simDirect,
  minSeconds as simMinSeconds,
  tapsOf,
} from "./recall-sim.ts";

// The schema side of the recall type (Flashback). The rules live in
// recall-sim.ts without zod, so the client view shares them without shipping
// zod. The zod bounds only cap the work early; `levelProblem` is the
// authority. A level states its one answer, so there is no `unique`.

const Square = z
  .number()
  .int()
  .min(0)
  .max(MAX_SIZE ** 2 - 1);

export const schema = z
  .strictObject({
    size: z.number().int().max(MAX_SIZE),
    rounds: z.array(z.array(Square).max(MAX_ROUNDS)).max(MAX_ROUNDS),
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

/**
 * The right taps of all rounds, in order, in the level's own numbering,
 * whichever way the board was turned for the player.
 */
export const submissionSchema = z.strictObject({
  taps: z.array(Square).max(MAX_TAPS),
});

export const allowsTimeLimit = true;
export const timed = ["easy", "medium", "hard"] as const;

export type RecallData = z.infer<typeof schema>;
export type RecallSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly recall-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<RecallData, sim.RecallData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(data.data, sub.data.taps);
}

/** Every round's order, one after the other, or null for a bad level. */
export function solution(data: unknown): RecallSubmission | null {
  const d = schema.safeParse(data);
  return d.success ? { taps: tapsOf(d.data) } : null;
}

/** An easy level has a small grid and short rounds. */
export function direct(data: unknown): boolean {
  const d = schema.safeParse(data);
  return d.success && simDirect(d.data);
}

/** The shortest time limit that leaves room for a slip or two. */
export function minSeconds(data: unknown): number {
  const d = schema.safeParse(data);
  return d.success ? simMinSeconds(d.data) : 0;
}
