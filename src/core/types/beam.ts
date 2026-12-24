import { z } from "zod";
import { BASE, type Box, cellBox, HOME_ANGLE, seenShare } from "../iso.ts";
import type { Level } from "../level.ts";
import type * as sim from "./beam-sim.ts";
import {
  check,
  LEVEL_STEPS,
  LEVELS,
  levelProblem,
  MAX_CRYSTALS,
  MAX_PILLARS,
  MAX_SIDE,
  MIN_SIDE,
  nearest,
  parseBoard,
  SIDES,
  startOf,
  trace,
} from "./beam-sim.ts";
import type { VerifyResult } from "./common.ts";

// The schema side of Light Beam. The rules live in beam-sim.ts without zod, so
// the client shares them without shipping it. The zod bounds only cap the work
// early; `levelProblem` re-checks them.

const place = z.int().min(0).max(MAX_SIDE);
const quarter = z.int().min(0).max(3);

export const schema = z
  .strictObject({
    n: z.int().min(MIN_SIDE).max(MAX_SIDE),
    light: z.strictObject({ side: z.enum(SIDES), at: place, z: place }),
    pillars: z
      .array(
        z.strictObject({
          x: place,
          y: place,
          pieces: z.string().max(LEVELS),
          turns: z.array(quarter).max(LEVELS),
          start: quarter,
        }),
      )
      .min(1)
      .max(MAX_PILLARS),
    crystals: z
      .array(z.strictObject({ x: place, y: place, z: place }))
      .min(1)
      .max(MAX_CRYSTALS),
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

export const submissionSchema = z.strictObject({
  turns: z.array(quarter).max(MAX_PILLARS),
});

export const allowsTimeLimit = false;

export type BeamData = z.infer<typeof schema>;
export type BeamSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly beam-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<BeamData, sim.BeamData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(data.data, sub.data.turns);
}

/** The setting the fewest taps away; null when no setting lights them all. */
export function solution(data: unknown): BeamSubmission | null {
  const board = parseBoard(data);
  const turns = board && nearest(board, startOf(board));
  return turns ? { turns } : null;
}

/** An easy level: the light meets at most this many pillars. */
const DIRECT_PILLARS = 2;

export function direct(data: unknown): boolean {
  const board = parseBoard(data);
  const turns = solution(data)?.turns;
  if (!board || !turns) return false;
  const met = trace(board, turns).flatMap((r) =>
    r.pillar >= 0 ? [r.pillar] : [],
  );
  return new Set(met).size <= DIRECT_PILLARS;
}

/** The room around a piece and a crystal in their cell. */
const PIECE_INSET = 0.12;
const CRYSTAL_INSET = 0.26;

/**
 * Whether every piece and every crystal can be seen, each as a box with half of
 * what is turned to us uncovered: all at once in the first view (`home`), each
 * in some view (`turned`), or one in none.
 */
export function seen(data: unknown): "home" | "turned" | "never" {
  const board = parseBoard(data);
  if (!board) return "never";
  const { n } = board;
  const box = (x: number, y: number, z: number, inset: number) =>
    cellBox(
      x,
      y,
      (z + inset) * LEVEL_STEPS,
      (z + 1 - inset) * LEVEL_STEPS,
      inset,
    );
  const boxes: Box[] = [
    ...board.pillars.flatMap(({ x, y, pieces }) =>
      [...pieces].flatMap((piece, z) =>
        piece === "." ? [] : [box(x, y, z, PIECE_INSET)],
      ),
    ),
    ...board.crystals.map(({ x, y, z }) => box(x, y, z, CRYSTAL_INSET)),
  ];
  const isSeen = (i: number, turn: number) =>
    seenShare(
      {
        w: n,
        h: n,
        top: LEVELS * LEVEL_STEPS + BASE,
        angle: HOME_ANGLE + 90 * turn,
      },
      boxes,
      i,
      "all",
    ) >= 0.5;
  if (boxes.every((_, i) => isSeen(i, 0))) return "home";
  return boxes.every((_, i) => [0, 1, 2, 3].some((q) => isSeen(i, q)))
    ? "turned"
    : "never";
}
