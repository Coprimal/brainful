import { z } from "zod";
import type { Level } from "../level.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./fleet-sim.ts";
import {
  check,
  levelProblem,
  MAX_LENGTH,
  MAX_SHIPS,
  MAX_SIZE,
  MIN_SIZE,
} from "./fleet-sim.ts";
import { solve } from "./fleet-solve.ts";

export { direct, unique } from "./fleet-solve.ts";

// The schema side of the fleet type (Fleet). The rules live in fleet-sim.ts
// without zod; `levelProblem` and `check` stay the authority.

const rowsOf = (cell: RegExp) =>
  z.array(z.string().max(MAX_SIZE).regex(cell)).min(MIN_SIZE).max(MAX_SIZE);

export const schema = z
  .strictObject({
    rows: rowsOf(/^[.0-8]+$/),
    ships: z.array(z.int().min(1).max(MAX_LENGTH)).min(1).max(MAX_SHIPS),
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

export const submissionSchema = z.strictObject({ rows: rowsOf(/^[.#]+$/) });

export const allowsTimeLimit = false;

export type FleetData = z.infer<typeof schema>;
export type FleetSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly fleet-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<FleetData, sim.FleetData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(data.data, sub.data.rows);
}

/** A submission that solves the level, or null. */
export function solution(data: unknown): FleetSubmission | null {
  const rows = solve(data);
  return rows ? { rows } : null;
}
