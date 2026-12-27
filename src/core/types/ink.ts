import { z } from "zod";
import type { Level } from "../level.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./ink-sim.ts";
import {
  levelProblem,
  MAX_AGE,
  MAX_DROPS,
  MAX_SIDE,
  parsePaper,
  problemOf,
} from "./ink-sim.ts";
import { search } from "./ink-solve.ts";

export { direct, unique } from "./ink-solve.ts";

// The schema side of Days Ago. The rules live in ink-sim.ts, without zod, so
// the client shares them without shipping it. The zod bounds only cap the work
// early; `levelProblem` and `problemOf` check everything.

const Age = z.int().min(1).max(MAX_AGE);
const Coord = z
  .int()
  .min(0)
  .max(MAX_SIDE - 1);

export const schema = z
  .strictObject({
    rows: z.array(z.string().max(MAX_SIDE)).min(1).max(MAX_SIDE),
    ages: z.array(Age).min(1).max(MAX_DROPS),
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

export const submissionSchema = z.strictObject({
  /** The cell of each drop, and how many days ago it fell. */
  drops: z.array(z.tuple([Coord, Coord, Age])).max(MAX_DROPS),
});

export const allowsTimeLimit = false;

export type InkData = z.infer<typeof schema>;
export type InkSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly the plain type of ink-sim.ts.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<InkData, sim.InkData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  const paper = data.success ? parsePaper(data.data) : null;
  if (!paper) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  const drops = sub.data.drops.map(([x, y, age]) => ({
    // Right of the paper is no cell, not one of the next row.
    cell: x < paper.w ? y * paper.w + x : -1,
    age,
  }));
  const reason = problemOf(paper, drops);
  return reason ? { ok: false, reason } : { ok: true };
}

/** A submission that solves the level, or null. */
export function solution(data: unknown): InkSubmission | null {
  const paper = parsePaper(data);
  const [drops] = paper ? search(paper, 1).found : [];
  if (!paper || !drops) return null;
  return {
    drops: drops.map(({ cell, age }) => [
      cell % paper.w,
      Math.floor(cell / paper.w),
      age,
    ]),
  };
}
