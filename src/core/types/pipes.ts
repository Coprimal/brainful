import { z } from "zod";
import type { Level } from "../level.ts";
import { type Exam, type Turn, turnCell, turnGrid } from "../vary.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./pipes-sim.ts";
import { check, levelProblem, MAX_SIZE, SIDES } from "./pipes-sim.ts";
import { solve } from "./pipes-solve.ts";

export { direct, unique } from "./pipes-solve.ts";

// The schema side of the pipes type (Pipes). The rules live in pipes-sim.ts
// without zod, so the client view shares them without shipping zod. The zod
// bounds below only cap the work early; `levelProblem` and `check` are the
// authority and re-check every bound.

const Rows = z.array(z.string().max(MAX_SIZE)).min(1).max(MAX_SIZE);
const Place = z
  .int()
  .min(0)
  .max(MAX_SIZE - 1);

export const schema = z
  .strictObject({
    rows: Rows,
    source: z.strictObject({ x: Place, y: Place }),
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

export const submissionSchema = z.strictObject({ rows: Rows });

export const allowsTimeLimit = true;

export type PipesData = z.infer<typeof schema>;
export type PipesSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly pipes-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<PipesData, sim.PipesData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(data.data, sub.data.rows);
}

/** A submission that solves the level, or null. */
export function solution(data: unknown): PipesSubmission | null {
  const rows = solve(data);
  return rows ? { rows } : null;
}

/** Where side k (up, right, down, left) of a tile points after the turn. */
function turnSide(k: number, turn: Turn): number {
  const to = turn & 1 ? 3 - k : k;
  const flipped = turn & (to % 2 ? 2 : 4);
  return flipped ? (to + 2) % 4 : to;
}

/** A tile (a hex digit) with its open sides turned. */
function turnTile(tile: string, turn: Turn): string {
  const open = SIDES.filter((k) => Number.parseInt(tile, 16) & (1 << k));
  const sides = open.map((k) => 1 << turnSide(k, turn));
  return sides.reduce((a, b) => a | b, 0).toString(16);
}

export const exam: Exam = {
  seconds: [80, 200, 490],
  vary(data, turn) {
    const { rows, source } = data as PipesData;
    const tiles = rows.map((row) => [...row].map((t) => turnTile(t, turn)));
    return {
      rows: turnGrid(tiles, turn).map((row) => row.join("")),
      source: turnCell(source, rows[0].length, rows.length, turn),
    };
  },
};
