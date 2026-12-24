import { z } from "zod";
import type { Level } from "../level.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./slice-sim.ts";
import {
  answersOf,
  check,
  levelProblem,
  MAX_D,
  MAX_N,
  MAX_ROWS,
  OPTIONS,
  SOLID_NAMES,
} from "./slice-sim.ts";
import {
  APART,
  atAGlance,
  isPlain,
  nearest,
  planesSeen,
} from "./slice-solve.ts";

// The schema side of Slices. The rules live in slice-sim.ts without zod, so
// the client's view shares them without shipping it. The zod bounds only cap
// the work early; `levelProblem` is the authority.

const solid = z.enum(SOLID_NAMES);
const whole = z.int().min(-MAX_N).max(MAX_N);
const cut = {
  n: z.tuple([whole, whole, whole]),
  d: z.number().min(-MAX_D).max(MAX_D),
};
const place = z
  .int()
  .min(0)
  .max(OPTIONS - 1);

export const schema = z
  .strictObject({
    rows: z
      .array(
        z.strictObject({
          solid,
          cut: z.strictObject(cut),
          wrong: z
            .array(
              z.union([
                z.strictObject({ ...cut, solid: solid.exactOptional() }),
                z.strictObject({ seen: z.literal(true) }),
              ]),
            )
            .max(OPTIONS - 1),
          at: place,
        }),
      )
      .max(MAX_ROWS),
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

/** The place of the option picked for each question. */
export const submissionSchema = z.strictObject({
  picks: z.array(place).max(MAX_ROWS),
});

export const allowsTimeLimit = false;

export type SliceData = z.infer<typeof schema>;
export type SliceSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly slice-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<SliceData, sim.SliceData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(data.data, sub.data.picks);
}

/** The right options, or null for a bad level. */
export function solution(data: unknown): SliceSubmission | null {
  if (levelProblem(data)) return null;
  return { picks: answersOf(data as sim.SliceData) };
}

/** No option looks like another one, so only one has the shape of the cut. */
export function unique(data: unknown): "unique" | "none" | "multiple" {
  if (levelProblem(data)) return "none";
  return nearest(data as sim.SliceData) >= APART ? "unique" : "multiple";
}

export function direct(data: unknown): boolean {
  if (levelProblem(data)) return false;
  const d = data as sim.SliceData;
  return isPlain(d) && atAGlance(d);
}

export function seen(data: unknown): "home" | "turned" | "never" {
  return levelProblem(data) ? "never" : planesSeen(data as sim.SliceData);
}
