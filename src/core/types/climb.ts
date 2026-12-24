import { z } from "zod";
import {
  BASE,
  type Box,
  cellBox,
  HOME_ANGLE,
  seenShare,
  type View,
} from "../iso.ts";
import type { Level } from "../level.ts";
import { BOX_INSET } from "../room.ts";
import type * as sim from "./climb-sim.ts";
import {
  check,
  levelProblem,
  MAX_CRATES,
  MAX_HEIGHT,
  MAX_MOVES,
  MAX_SIDE,
  parseBoard,
  replay,
  startOf,
} from "./climb-sim.ts";
import { SOLVE_BUDGET, solve } from "./climb-solve.ts";
import type { VerifyResult } from "./common.ts";

// The schema side of Step Up. The rules live in climb-sim.ts and the search in
// climb-solve.ts, both without zod, so the client shares them without shipping
// it. The zod bounds only cap the work early; `levelProblem` re-checks them.

const rows = z.array(z.string().max(MAX_SIDE)).min(1).max(MAX_SIDE);

export const schema = z
  .strictObject({ ground: rows, items: rows })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

export const submissionSchema = z.strictObject({
  moves: z
    .string()
    .max(MAX_MOVES)
    .regex(/^[UDLR]*$/),
});

export const allowsTimeLimit = false;

export type ClimbData = z.infer<typeof schema>;
export type ClimbSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly climb-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<ClimbData, sim.ClimbData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  const board = data.success ? parseBoard(data.data) : null;
  if (!board) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(board, sub.data.moves);
}

/** The fewest moves to the flag; null when there is no way or no end to it. */
export function solution(data: unknown): ClimbSubmission | null {
  const board = parseBoard(data);
  if (!board) return null;
  const r = solve(board, startOf(board), SOLVE_BUDGET);
  return r.kind === "found" ? { moves: r.moves } : null;
}

/** An easy level: one push, and the flag at most this many moves away. */
const DIRECT = { moves: 8, pushes: 1 };

export function direct(data: unknown): boolean {
  const board = parseBoard(data);
  if (!board) return false;
  return solve(board, startOf(board), SOLVE_BUDGET, DIRECT).kind === "found";
}

/**
 * How well the board can be seen at the start; a cell counts from half of its
 * top on, a crate stands for the cell under it. `home`: every cell in the
 * first view. `lost`: the walker, the flag or a crate is hidden in the first
 * view. `never`: a cell the solution needs is hidden in all four views.
 */
export function seen(data: unknown): "home" | "turned" | "lost" | "never" {
  const board = parseBoard(data);
  if (!board) return "never";
  const { w, h, ground } = board;
  const isCrate = (i: number) => board.crates.includes(i);
  const cell = (i: number, z0: number, z1: number, inset = 0) =>
    cellBox(i % w, Math.floor(i / w), z0, z1, inset);
  const boxes: Box[] = ground.map((z, i) => cell(i, -BASE, z));
  // Where the box to look at for cell i stands in `boxes`.
  const tops = ground.map((z, i) =>
    isCrate(i) ? boxes.push(cell(i, z, z + 1, BOX_INSET)) - 1 : i,
  );
  const isSeen = (i: number, quarter: number) => {
    const angle = HOME_ANGLE + 90 * quarter;
    const view: View = { w, h, top: MAX_HEIGHT + MAX_CRATES, angle };
    return seenShare(view, boxes, tops[i] ?? i, "top") >= 0.5;
  };
  if (ground.every((_, i) => isSeen(i, 0))) return "home";

  const { states } = replay(board, solution(data)?.moves ?? "");
  const needed = new Set([
    board.flag,
    ...states.flatMap((s) => [s.at, ...s.crates.map((c) => c.cell)]),
  ]);
  if (![...needed].every((i) => [0, 1, 2, 3].some((q) => isSeen(i, q)))) {
    return "never";
  }
  const pieces = [board.start, board.flag, ...board.crates];
  return pieces.every((i) => isSeen(i, 0)) ? "turned" : "lost";
}
