import { z } from "zod";
import { CAMERA, HOME_ANGLE, STEP } from "../iso.ts";
import type { Level } from "../level.ts";
import {
  type Exam,
  mirrors,
  TURNS,
  type Turn,
  turnCell,
  turnRows,
} from "../vary.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./cubes-sim.ts";
import {
  answersOf,
  check,
  type Hole,
  levelProblem,
  MAX_HOLES,
  MAX_NUMBER,
  MAX_PAINTED,
  MAX_ROWS,
  MAX_SIDE,
  type Row,
} from "./cubes-sim.ts";

// The schema side of Count the Cubes. The rules live in cubes-sim.ts without
// zod, so the client's view shares them without shipping it. The zod bounds
// only cap the work early; `levelProblem` is the authority.

const heights = z.array(z.string().max(MAX_SIDE)).max(MAX_SIDE);
const place = z.int().min(0).max(MAX_SIDE);

export const schema = z
  .strictObject({
    rows: z
      .array(
        z.discriminatedUnion("kind", [
          z.strictObject({ kind: z.literal("stack"), heights }),
          z.strictObject({ kind: z.literal("missing"), heights }),
          z.strictObject({
            kind: z.literal("painted"),
            heights,
            sides: z.int().min(0).max(MAX_PAINTED),
          }),
          z.strictObject({
            kind: z.literal("drilled"),
            size: place,
            holes: z
              .array(
                z.strictObject({
                  axis: z.enum(["x", "y", "z"]),
                  a: place,
                  b: place,
                }),
              )
              .max(MAX_HOLES),
          }),
        ]),
      )
      .max(MAX_ROWS),
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

/** The number typed for each question. */
export const submissionSchema = z.strictObject({
  numbers: z.array(z.int().min(0).max(MAX_NUMBER)).max(MAX_ROWS),
});

export const allowsTimeLimit = false;

export type CubesData = z.infer<typeof schema>;
export type CubesSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly cubes-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<CubesData, sim.CubesData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(data.data, sub.data.numbers);
}

/** The right numbers, or null for a bad level. */
export function solution(data: unknown): CubesSubmission | null {
  if (levelProblem(data)) return null;
  return { numbers: answersOf(data as sim.CubesData) };
}

/** An easy level: whole cubes only, and at most this many to count. */
const DIRECT_MAX = 10;

export function direct(data: unknown): boolean {
  if (levelProblem(data)) return false;
  const d = data as sim.CubesData;
  return (
    d.rows.every(({ kind }) => kind === "stack" || kind === "missing") &&
    answersOf(d).every((n) => n <= DIRECT_MAX)
  );
}

/** A tower counts as seen from this much of its top on. */
const SEEN = 0.3;
/** Where a top is looked at: a 5x5 grid of points on it, as in `seenShare`. */
const SAMPLES = [0.1, 0.3, 0.5, 0.7, 0.9];
const RAD = Math.PI / 180;

/**
 * Whether enough of the top at (x, y) shows from `angle`. The same as asking
 * `seenShare`, but fast enough to ask for every turn of a building during a
 * request: from each point it goes toward the viewer until a tower is in the
 * way.
 */
function topSeen(high: number[][], x: number, y: number, angle: number) {
  const h = high[y][x];
  const right = Math.sin(angle * RAD);
  const near = Math.cos(angle * RAD);
  /** The higher towers, and how far off each can still cover this top. */
  const towers = high.flatMap((line, j) =>
    line.flatMap((other, i) => {
      const reach = ((other - h) * STEP) / Math.tan(CAMERA * RAD);
      return reach > 0 ? [{ dx: i - x, dy: j - y, reach }] : [];
    }),
  );
  const isCovered = (u: number, v: number) =>
    towers.some(({ dx, dy, reach }) => {
      const [x0, x1] = [(dx - u) / right, (dx + 1 - u) / right];
      const [y0, y1] = [(dy - v) / near, (dy + 1 - v) / near];
      const from = Math.max(Math.min(x0, x1), Math.min(y0, y1));
      const to = Math.min(Math.max(x0, x1), Math.max(y0, y1));
      return from < to && to > 0 && from < reach;
    });
  let seen = 0;
  for (const u of SAMPLES)
    for (const v of SAMPLES) if (!isCovered(u, v)) seen++;
  return seen >= SEEN * SAMPLES.length ** 2;
}

/** Whether each top shows in one of the views, in quarters from the first. */
function allSeen(row: Row, quarters: readonly number[]): boolean {
  if (row.kind === "drilled") return true;
  const high = row.heights.map((line) => Array.from(line, Number));
  return high.every((line, y) =>
    line.every((_, x) =>
      quarters.some((q) => topSeen(high, x, y, HOME_ANGLE + 90 * q)),
    ),
  );
}

/**
 * Every tower and every empty cell of the floor must show its top: an empty
 * cell nobody sees could hold a cube. The openings of a drilled cube always
 * show: one end of each hole is on a side the first view shows.
 */
function rowSeen(row: Row): "home" | "turned" | "never" {
  if (allSeen(row, [0])) return "home";
  return allSeen(row, [0, 1, 2, 3]) ? "turned" : "never";
}

/** How well the buildings can be seen: as the worst of them. */
export function seen(data: unknown): "home" | "turned" | "never" {
  if (levelProblem(data)) return "never";
  const all = (data as sim.CubesData).rows.map(rowSeen);
  if (all.includes("never")) return "never";
  return all.includes("turned") ? "turned" : "home";
}

/** A hole along x or y keeps its height `b`; one along z has none. */
function turnHole({ axis, a, b }: Hole, size: number, turn: Turn): Hole {
  if (axis === "z") {
    const to = turnCell({ x: a, y: b }, size, size, turn);
    return { axis, a: to.x, b: to.y };
  }
  const start = axis === "x" ? { x: 0, y: a } : { x: a, y: 0 };
  const to = turnCell(start, size, size, turn);
  const alongX = (axis === "x") !== ((turn & 1) === 1);
  return alongX ? { axis: "x", a: to.y, b } : { axis: "y", a: to.x, b };
}

const turnRow = (row: Row, turn: Turn): Row =>
  row.kind === "drilled"
    ? { ...row, holes: row.holes.map((h) => turnHole(h, row.size, turn)) }
    : { ...row, heights: turnRows(row.heights, turn) };

/** The turns that make a building no harder to see. */
function turnsOf(row: Row): readonly Turn[] {
  const own = rowSeen(row);
  if (own === "home")
    return TURNS.filter((turn) => allSeen(turnRow(row, turn), [0]));
  // A turn without a mirror shows the same four views in another order, and
  // all mirrored ones share their four, so turn 1 speaks for them.
  const canMirror = own === "never" || rowSeen(turnRow(row, 1)) !== "never";
  return TURNS.filter((turn) => canMirror || !mirrors(turn));
}

export const exam: Exam = {
  seconds: [60, 150, 300],
  once: true,
  turns(data) {
    const allowed = (data as CubesData).rows.map(turnsOf);
    return TURNS.filter((turn) => allowed.every((list) => list.includes(turn)));
  },
  vary(data, turn, shuffled) {
    const { rows } = data as CubesData;
    return { rows: shuffled(rows).map((row) => turnRow(row, turn)) };
  },
};
