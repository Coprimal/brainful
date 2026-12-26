import { z } from "zod";
import { after, check, isSolved, MAX_TURNS } from "../layers.ts";
import type { Level } from "../level.ts";
import type { VerifyResult } from "./common.ts";
import {
  levelProblem,
  MAX_MIX,
  PYRAMID,
  startOf,
  type TetraData,
  wayHome,
} from "./tetra-sim.ts";

// The schema side of the tetra type (Color Pyramid). The rules live in
// tetra-sim.ts and layers.ts without zod. The zod bounds below only cap the
// work early; `levelProblem` is the authority and re-checks every bound.

const Turn = z.string().regex(/^[0-3][trb][+-]$/);

export const schema = z
  .strictObject({ mix: z.array(Turn).min(1).max(MAX_MIX) })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

/** The turns: corner, part and way, as in a level's `mix`. */
export const submissionSchema = z.strictObject({
  moves: z.array(Turn).max(MAX_TURNS),
});

export const allowsTimeLimit = false;

export type TetraSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly tetra-sim.ts's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<z.infer<typeof schema>, TetraData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(PYRAMID, startOf(data.data), sub.data.moves);
}

/** The fewest turns that solve the level. */
export function solution(data: unknown): TetraSubmission | null {
  if (levelProblem(data)) return null;
  return { moves: wayHome(startOf(data as TetraData)) };
}

/** Easy: one turn away. */
export function direct(data: unknown): boolean {
  if (levelProblem(data)) return false;
  const s = startOf(data as TetraData);
  return [...PYRAMID.turns.keys()].some((m) =>
    isSolved(PYRAMID, after(PYRAMID, s, m)),
  );
}
