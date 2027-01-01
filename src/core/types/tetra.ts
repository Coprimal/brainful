import { z } from "zod";
import { after, check, MAX_TURNS } from "../layers.ts";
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

/** On each side the stickers of its most common color, added up. */
export function rightOf(s: string): number {
  const counts = PYRAMID.sideOf.reduce<Record<string, number>[]>(
    (sides, side, i) => {
      sides[side] ??= {};
      sides[side][s[i]] = (sides[side][s[i]] ?? 0) + 1;
      return sides;
    },
    [],
  );
  return counts.reduce(
    (sum, side) => sum + Math.max(...Object.values(side)),
    0,
  );
}

/** The most turns of an easy level, and how many of them may turn a row. */
const DIRECT = { turns: 3, rows: 1 };

/**
 * Easy: at most one row to turn, the rest twisted tips, and whoever always
 * turns what puts the most stickers right gets home on a shortest way.
 */
export function direct(data: unknown): boolean {
  if (levelProblem(data)) return false;
  const s = startOf(data as TetraData);
  const way = wayHome(s);
  const rows = way.filter((turn) => turn[1] !== "t").length;
  return (
    way.length <= DIRECT.turns &&
    rows <= DIRECT.rows &&
    leadsHome(s, way.length)
  );
}

/** Whether each best turn is on a shortest way, which has `left` turns. */
function leadsHome(s: string, left: number): boolean {
  if (left === 0) return true;
  const ends = [...PYRAMID.turns.keys()].map((m) => after(PYRAMID, s, m));
  const most = Math.max(...ends.map(rightOf));
  return ends
    .filter((q) => rightOf(q) === most)
    .every((q) => wayHome(q).length === left - 1 && leadsHome(q, left - 1));
}
