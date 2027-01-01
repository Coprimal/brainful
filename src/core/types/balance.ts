import { z } from "zod";
import type { Level } from "../level.ts";
import { type Exam, relabel, turnEdge, turnRows } from "../vary.ts";
import type * as sim from "./balance-sim.ts";
import { check, levelProblem, MAX_N, MIN_N } from "./balance-sim.ts";
import { solve } from "./balance-solve.ts";
import type { VerifyResult } from "./common.ts";

export { direct, unique } from "./balance-solve.ts";

// The schema side of the balance type. The rules live in balance-sim.ts
// without zod; `levelProblem` and `check` stay the authority.

const Coord = z
  .int()
  .min(0)
  .max(MAX_N - 1);

// A row's length depends on n, so the schemas only bound it; levelProblem
// and check compare it with n exactly.
const Row = z
  .string()
  .min(MIN_N)
  .max(MAX_N)
  .regex(/^[01.]+$/);
const Grid = z.array(Row).min(MIN_N).max(MAX_N);

export const schema = z
  .strictObject({
    n: z.int().min(MIN_N).max(MAX_N),
    givens: Grid,
    marks: z
      .array(
        z.strictObject({
          x: Coord,
          y: Coord,
          side: z.enum(["r", "d"]),
          kind: z.enum(["=", "x"]),
        }),
      )
      .max(2 * MAX_N * (MAX_N - 1))
      .optional(),
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

// Empty cells (`.`) parse, so an unfinished grid reaches check as "not-full";
// so does a grid of another size than the level's.
export const submissionSchema = z.strictObject({ grid: Grid });

export const allowsTimeLimit = true;

export type BalanceData = z.infer<typeof schema>;
export type BalanceSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly balance-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<BalanceData, sim.BalanceData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(data.data, sub.data.grid);
}

/** A submission that solves the level, or null. */
export function solution(data: unknown): BalanceSubmission | null {
  const grid = solve(data);
  return grid ? { grid } : null;
}

export const exam: Exam = {
  seconds: [100, 310, 510],
  vary(data, turn, shuffled) {
    const { n, givens, marks } = data as BalanceData;
    const swap = relabel(["0", "1"], shuffled(["0", "1"]));
    return {
      n,
      givens: turnRows(givens, turn).map(swap),
      ...(marks && { marks: marks.map((e) => turnEdge(e, n, n, turn).edge) }),
    };
  },
};
