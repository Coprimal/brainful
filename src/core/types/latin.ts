import { z } from "zod";
import type { Level } from "../level.ts";
import { type Exam, relabel, turnEdge, turnRows } from "../vary.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./latin-sim.ts";
import { check, levelProblem, MAX_SIZE, MIN_SIZE } from "./latin-sim.ts";
import { solve } from "./latin-solve.ts";

export { direct, unique } from "./latin-solve.ts";

// The schema side of the latin type. The rules live in latin-sim.ts without
// zod; `levelProblem` and `check` stay the authority.

// One row: 4 to 6 chars, each a number or `.` (empty).
const Row = z.string().regex(/^[1-6.]{4,6}$/);
const Grid = z.array(Row).min(MIN_SIZE).max(MAX_SIZE);
const Coord = z
  .int()
  .min(0)
  .max(MAX_SIZE - 1);
const Sign = z.strictObject({
  x: Coord,
  y: Coord,
  side: z.enum(["r", "d"]),
  kind: z.enum([">", "<"]),
});

export const schema = z
  .strictObject({
    n: z.int().min(MIN_SIZE).max(MAX_SIZE),
    givens: Grid,
    signs: z.array(Sign).max(2 * MAX_SIZE * (MAX_SIZE - 1)),
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

// Empty cells (`.`) parse, so an unfinished grid reaches check as "not-full".
export const submissionSchema = z.strictObject({ grid: Grid });

export const allowsTimeLimit = true;

export type LatinData = z.infer<typeof schema>;
export type LatinSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly latin-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<LatinData, sim.LatinData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(data.data, sub.data.grid);
}

/** A submission that solves the level, or null. */
export function solution(data: unknown): LatinSubmission | null {
  const grid = solve(data);
  return grid ? { grid } : null;
}

export const exam: Exam = {
  seconds: [120, 330, 570],
  vary(data, turn, shuffled) {
    const { n, givens, signs } = data as LatinData;
    // Half the variants count from the other end: v becomes n + 1 - v.
    const [reversed] = shuffled([false, true]);
    const numbers = Array.from({ length: n }, (_, i) => String(i + 1));
    const recount = relabel(numbers, [...numbers].reverse());
    const rows = turnRows(givens, turn);
    return {
      n,
      givens: reversed ? rows.map(recount) : rows,
      signs: signs.map((sign) => {
        const { edge, swapped } = turnEdge(sign, n, n, turn);
        // Swapped ends flip the sign, and so does the count: both cancel out.
        if (swapped === reversed) return edge;
        return { ...edge, kind: edge.kind === ">" ? "<" : ">" };
      }),
    };
  },
};
