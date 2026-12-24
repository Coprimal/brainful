import { z } from "zod";
import type { Level } from "../level.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./labyrinth-sim.ts";
import {
  boardOf,
  check,
  levelProblem,
  MAX_MOVES,
  MAX_SIDE,
  MIN_SIDE,
} from "./labyrinth-sim.ts";
import { wayOut } from "./labyrinth-solve.ts";

export { direct } from "./labyrinth-solve.ts";

// The schema side of the labyrinth type (Classic Maze). The rules live in
// labyrinth-sim.ts without zod; `levelProblem` and `check` stay the authority.

const Gap = z.string().regex(/^[TRBL]\d{1,2}$/);

export const schema = z
  .strictObject({
    rows: z
      .array(
        z
          .string()
          .max(MAX_SIDE)
          .regex(/^[0-3]+$/),
      )
      .min(MIN_SIDE)
      .max(MAX_SIDE),
    in: Gap,
    out: Gap,
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

/** The steps of the line, from the entrance's cell to the exit's. */
export const submissionSchema = z.strictObject({
  moves: z
    .string()
    .max(MAX_MOVES)
    .regex(/^[UDLR]*$/),
});

export const allowsTimeLimit = true;

export type LabyrinthData = z.infer<typeof schema>;
export type LabyrinthSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly labyrinth-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<LabyrinthData, sim.LabyrinthData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  const b = data.success ? boardOf(data.data) : null;
  if (!b) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(b, sub.data.moves);
}

/** The submission that solves the level (there is one), or null. */
export function solution(data: unknown): LabyrinthSubmission | null {
  const b = boardOf(data);
  return b && { moves: wayOut(b) };
}
