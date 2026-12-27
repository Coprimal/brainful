import { z } from "zod";
import type { Level } from "../level.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./pin-sim.ts";
import { COLS, check, levelProblem, MAX_PINS, MAX_ROWS } from "./pin-sim.ts";
import * as solve from "./pin-solve.ts";

// The schema side of the "pin" type (Pull the Pin). The rules live in
// pin-sim.ts without zod, so the client view shares them. The bounds below
// only cap the work early; `levelProblem` is the authority.

const grid = z.array(z.string().max(COLS)).max(MAX_ROWS);

export const schema = z
  .strictObject({ things: grid, pins: grid, basket: z.int() })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

/** The pins in the order they are pulled. */
export const submissionSchema = z.strictObject({
  pulls: z
    .array(
      z
        .int()
        .min(0)
        .max(MAX_PINS - 1),
    )
    .max(MAX_PINS),
});

export const allowsTimeLimit = false;

export type PinData = z.infer<typeof schema>;
export type PinSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly pin-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<PinData, sim.PinData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(data.data, sub.data.pulls);
}

/** The fewest pulls that win, or null when it can't be done. */
export function solution(data: unknown): PinSubmission | null {
  const d = schema.safeParse(data);
  const pulls = d.success ? solve.shortest(d.data) : null;
  return pulls && { pulls };
}

/** An easy level: seeing one fall ahead is enough. */
export function direct(data: unknown): boolean {
  const d = schema.safeParse(data);
  return d.success && solve.direct(d.data);
}

/** For levels:check: what makes a level that can be won unclear. */
export function flaw(data: unknown): string | null {
  const d = schema.safeParse(data);
  return d.success ? solve.flaw(d.data) : "not a valid level";
}
