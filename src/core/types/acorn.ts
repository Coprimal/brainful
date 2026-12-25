import { z } from "zod";
import type { Level } from "../level.ts";
import type * as sim from "./acorn-sim.ts";
import {
  ACTION,
  check,
  levelProblem,
  MAX_MOVES,
  MAX_TICKS,
} from "./acorn-sim.ts";
import * as solve from "./acorn-solve.ts";
import type { VerifyResult } from "./common.ts";

// The schema side of the "acorn" type. The rules live in acorn-sim.ts without
// zod, so the client view shares them. The bounds below only cap the work
// early; `levelProblem` is the authority.

const place = z.tuple([z.int(), z.int()]);
/** A place, then a rope's length or a ring's radius. */
const circle = z.tuple([z.int(), z.int(), z.int()]);
const moves = z
  .array(
    z.tuple([z.int().min(0).max(MAX_TICKS), z.string().max(2).regex(ACTION)]),
  )
  .max(MAX_MOVES);

export const schema = z
  .strictObject({
    ropes: z.array(circle).min(1).max(4),
    rings: z.array(circle).max(3),
    bubbles: z.array(place).max(2),
    fans: z.array(z.tuple([z.int(), z.enum(["left", "right"])])).max(2),
    gems: z.array(place).max(3),
    basket: place,
    solution: moves,
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

export const submissionSchema = z.strictObject({ moves });

export const allowsTimeLimit = false;

export type AcornData = z.infer<typeof schema>;
export type AcornSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly acorn-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<AcornData, sim.AcornData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(data.data, sub.data.moves);
}

/** The stored moves; levels:check has `verify` play them. */
export function solution(data: unknown): AcornSubmission | null {
  const d = schema.safeParse(data);
  return d.success ? { moves: d.data.solution } : null;
}

/** An easy level: never a timing, and haste is forgiven. */
export function direct(data: unknown): boolean {
  const d = schema.safeParse(data);
  return d.success && solve.direct(d.data);
}

/** For levels:check: what makes a valid level unfair or unclear. */
export function flaw(data: unknown): string | null {
  const d = schema.safeParse(data);
  return d.success ? solve.flaw(d.data) : "not a valid level";
}
