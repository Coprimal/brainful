import { z } from "zod";
import type { Level } from "../level.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./gears-sim.ts";
import {
  check,
  levelProblem,
  MAX_PEGS,
  MAX_RADIUS,
  MAX_TRAY,
} from "./gears-sim.ts";
import * as solve from "./gears-solve.ts";

// The schema side of the "gears" type (Gears). The rules live in gears-sim.ts
// without zod, so the client view shares them. The schema only gives the shape
// and caps the work early; `levelProblem` is the authority on the rest.

const gear = z.tuple([z.int(), z.int(), z.int()]);
/** With the way it turns. */
const turning = z.tuple([z.int(), z.int(), z.int(), z.literal([1, -1])]);

export const schema = z
  .strictObject({
    height: z.int().optional(),
    motor: turning,
    bells: z.array(turning).max(MAX_PEGS),
    still: z.array(gear).max(MAX_PEGS),
    pegs: z.array(z.tuple([z.int(), z.int()])).max(MAX_PEGS),
    tray: z.array(z.int()).max(MAX_TRAY),
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

/** The radius on each peg, 0 for none. */
export const submissionSchema = z.strictObject({
  on: z.array(z.int().min(0).max(MAX_RADIUS)).max(MAX_PEGS),
});

export const allowsTimeLimit = false;

export type GearsData = z.infer<typeof schema>;
export type GearsSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly gears-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<GearsData, sim.GearsData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(data.data, sub.data.on);
}

/** A placement that wins, or null when none is found. */
export function solution(data: unknown): GearsSubmission | null {
  const d = schema.safeParse(data);
  const on = d.success ? solve.solution(d.data) : null;
  return on && { on };
}

/** One placement only must win, among those with a gear too many as well. */
export function unique(
  data: unknown,
): "unique" | "none" | "multiple" | "unknown" {
  const d = schema.safeParse(data);
  return d.success ? solve.unique(d.data) : "none";
}

/** An easy level: at most two ways to join the motor and the only bell. */
export function direct(data: unknown): boolean {
  const d = schema.safeParse(data);
  return d.success && solve.direct(d.data);
}

/** For levels:check: what makes a level that can be won unclear. */
export function flaw(data: unknown): string | null {
  const d = schema.safeParse(data);
  return d.success ? solve.flaw(d.data) : "not a valid level";
}
