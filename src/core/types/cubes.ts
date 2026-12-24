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
import type { VerifyResult } from "./common.ts";
import type * as sim from "./cubes-sim.ts";
import {
  answersOf,
  check,
  levelProblem,
  MAX_HOLES,
  MAX_NUMBER,
  MAX_PAINTED,
  MAX_ROWS,
  MAX_SIDE,
  type Row,
  solidOf,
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

/**
 * Every tower and every empty cell of the floor must show its top: an empty
 * cell nobody sees could hold a cube. The openings of a drilled cube always
 * show: one end of each hole is on a side the first view shows.
 */
function rowSeen(row: Row): "home" | "turned" | "never" {
  if (row.kind === "drilled") return "home";
  const { w, d, top } = solidOf(row);
  const boxes: Box[] = row.heights.flatMap((line, y) =>
    Array.from(line, (h, x) => cellBox(x, y, -BASE, Number(h))),
  );
  const isSeen = (i: number, quarter: number) => {
    const angle = HOME_ANGLE + 90 * quarter;
    const view: View = { w, h: d, top, angle };
    return seenShare(view, boxes, i, "top") >= SEEN;
  };
  if (boxes.every((_, i) => isSeen(i, 0))) return "home";
  return boxes.every((_, i) => [0, 1, 2, 3].some((q) => isSeen(i, q)))
    ? "turned"
    : "never";
}

/** How well the buildings can be seen: as the worst of them. */
export function seen(data: unknown): "home" | "turned" | "never" {
  if (levelProblem(data)) return "never";
  const all = (data as sim.CubesData).rows.map(rowSeen);
  if (all.includes("never")) return "never";
  return all.includes("turned") ? "turned" : "home";
}
