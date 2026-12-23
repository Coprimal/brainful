import { z } from "zod";
import type { Level } from "../level.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./knight-sim.ts";
import { boardOf, check, levelProblem, MAX_SIDE } from "./knight-sim.ts";
import { finish } from "./knight-solve.ts";

export { direct } from "./knight-solve.ts";

// The schema side of the knight type (Knight's Tour). The rules live in
// knight-sim.ts without zod, so the client view shares them without shipping
// zod. The zod bounds below only cap the work early; `levelProblem` is the
// authority and re-checks every bound.

export const schema = z
  .strictObject({
    rows: z.array(z.string().max(MAX_SIDE)).max(MAX_SIDE),
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

const At = z
  .int()
  .min(0)
  .max(MAX_SIDE - 1);

/** The squares as [x, y], in the order the knight is on them. */
export const submissionSchema = z.strictObject({
  walk: z.array(z.tuple([At, At])).max(MAX_SIDE * MAX_SIDE),
});

export const allowsTimeLimit = false;

export type KnightData = z.infer<typeof schema>;
export type KnightSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly knight-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<KnightData, sim.KnightData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  const b = boardOf(data.data);
  // Beside the board is no square; its index would be one of the next row.
  if (sub.data.walk.some(([x, y]) => x >= b.w || y >= b.h))
    return { ok: false, reason: "no-square" };
  return check(
    b,
    sub.data.walk.map(([x, y]) => y * b.w + x),
  );
}

/** A submission that solves the level, or null. */
export function solution(data: unknown): KnightSubmission | null {
  if (levelProblem(data)) return null;
  const b = boardOf(data as sim.KnightData);
  const walk = finish(b, [b.start]);
  if (walk === null || walk === "unknown") return null;
  return { walk: walk.map((i) => [i % b.w, Math.floor(i / b.w)]) };
}
