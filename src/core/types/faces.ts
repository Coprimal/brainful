import { z } from "zod";
import { after, check, isSolved, MAX_TURNS } from "../layers.ts";
import type { Level } from "../level.ts";
import type { VerifyResult } from "./common.ts";
import {
  cubeOf,
  type FacesData,
  levelProblem,
  MAX_MIX,
  startOf,
  wayHome,
} from "./faces-sim.ts";

// The schema side of the faces type (Color Cube). The rules live in
// faces-sim.ts and layers.ts without zod. The zod bounds below only cap the
// work early; `levelProblem` is the authority and re-checks every bound.

const Turn = z.string().regex(/^[xyz][0-2][+-]$/);

export const schema = z
  .strictObject({
    size: z.number().int().min(2).max(3),
    mix: z.array(Turn).min(1).max(MAX_MIX[2]),
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

/** The turns: axis, layer and way, as in a level's `mix`. */
export const submissionSchema = z.strictObject({
  moves: z.array(Turn).max(MAX_TURNS),
});

export const allowsTimeLimit = false;

export type FacesSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly faces-sim.ts's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<z.infer<typeof schema>, FacesData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(cubeOf(data.data.size), startOf(data.data), sub.data.moves);
}

/** The fewest turns that solve the level, or null. */
export function solution(data: unknown): FacesSubmission | null {
  if (levelProblem(data)) return null;
  const level = data as FacesData;
  const moves = wayHome(cubeOf(level.size), startOf(level));
  return moves && { moves };
}

/**
 * Easy: one turn away, or two about the same axis, where only the layers of that
 * axis are out of line.
 */
export function direct(data: unknown): boolean {
  if (levelProblem(data)) return false;
  const cube = cubeOf((data as FacesData).size);
  const turns = [...cube.turns.keys()];
  const s = startOf(data as FacesData);
  return turns.some((first) => {
    const next = after(cube, s, first);
    return (
      isSolved(cube, next) ||
      turns.some(
        (m) => m[0] === first[0] && isSolved(cube, after(cube, next, m)),
      )
    );
  });
}
