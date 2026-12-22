import { z } from "zod";
import type { Level } from "../level.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./robot-sim.ts";
import {
  COMMAND,
  check,
  DIRS,
  levelProblem,
  MAX_ROWS,
  MAX_SIDE,
  MAX_SLOTS,
} from "./robot-sim.ts";

// The schema side of the "robot" type. The rules live in robot-sim.ts without
// zod, so the client view shares them. The bounds below only cap the work
// early; `levelProblem` is the authority. A search for a program is not
// feasible, so the level stores one, and the guard runs it.

const Slot = z.string().max(2).regex(COMMAND).or(z.literal(""));
const Program = z.array(z.array(Slot).max(MAX_SLOTS)).max(MAX_ROWS);

export const schema = z
  .strictObject({
    rows: z.array(z.string().max(MAX_SIDE)).min(1).max(MAX_SIDE),
    start: z.strictObject({ x: z.int(), y: z.int(), dir: z.enum(DIRS) }),
    slots: z.array(z.int()).min(1).max(MAX_ROWS),
    solution: Program,
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

export const submissionSchema = z.strictObject({ program: Program });

export const allowsTimeLimit = false;

export type RobotData = z.infer<typeof schema>;
export type RobotSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly robot-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<RobotData, sim.RobotData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(data.data, sub.data.program);
}

/** The stored program, which the schema has run. */
export function solution(data: unknown): RobotSubmission | null {
  const d = schema.safeParse(data);
  return d.success ? { program: d.data.solution } : null;
}

/** The program is a plain list of moves: no row is called, no color asked. */
export function direct(data: unknown): boolean {
  const program = solution(data)?.program;
  return !!program && program.flat().every((c) => /^[FLR]?$/.test(c));
}
