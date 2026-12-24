import { z } from "zod";
import type { Level } from "../level.ts";
import { type Exam, turnRows } from "../vary.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./matrix-sim.ts";
import {
  answersOf,
  CELLS,
  check,
  levelProblem,
  MAX_QUESTIONS,
  OPTIONS,
  RANGES,
  SHAPES,
} from "./matrix-sim.ts";

export { direct, unique } from "./matrix-solve.ts";

// The schema side of the matrix type (Missing Picture). The rules live in
// matrix-sim.ts without zod, so the client view shares them without shipping
// zod. The zod bounds only cap the work early; `levelProblem` is the
// authority.

const scale = ([min, max]: readonly [number, number]) =>
  z.int().min(min).max(max).optional();
const Figure = z.strictObject({
  shape: z.enum(SHAPES),
  fill: scale(RANGES.fill),
  size: scale(RANGES.size),
  count: scale(RANGES.count),
  turn: scale(RANGES.turn),
});
const Dots = z.string().max(9);
const Place = z
  .int()
  .min(0)
  .max(OPTIONS - 1);

export const schema = z
  .strictObject({
    questions: z
      .array(
        z.discriminatedUnion("kind", [
          z.strictObject({
            kind: z.literal("figure"),
            cells: z.array(Figure).max(CELLS),
            options: z.array(Figure).max(OPTIONS),
            answer: Place,
          }),
          z.strictObject({
            kind: z.literal("dots"),
            cells: z.array(Dots).max(CELLS),
            options: z.array(Dots).max(OPTIONS),
            answer: Place,
          }),
        ]),
      )
      .max(MAX_QUESTIONS),
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

/** The place of the picked picture, one per question. */
export const submissionSchema = z.strictObject({
  picks: z.array(Place).max(MAX_QUESTIONS),
});

export const allowsTimeLimit = false;

export type MatrixData = z.infer<typeof schema>;
export type MatrixSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly matrix-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<MatrixData, sim.MatrixData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(data.data, sub.data.picks);
}

/** The right picks, or null for a bad level. */
export function solution(data: unknown): MatrixSubmission | null {
  if (levelProblem(data)) return null;
  return { picks: answersOf(data as sim.MatrixData) };
}

/** An arrow is the only shape that can point somewhere: it stays. */
const PLAIN: readonly sim.Shape[] = SHAPES.filter((s) => s !== "arrow");
const PLACES = Array.from({ length: OPTIONS }, (_, i) => i);

export const exam: Exam = {
  seconds: [60, 120, 240],
  once: true,
  vary(data, turn, shuffled) {
    const questions = shuffled((data as MatrixData).questions);
    const places = questions.map(() => shuffled(PLACES));
    const names = questions.map(() => shuffled(PLAIN));
    return {
      questions: questions.map(({ kind, cells, options, answer }, i) => {
        // The rules only ask which shapes are equal, and look at each dot by
        // itself: neither a new name nor a turn changes what fits.
        const change = (p: sim.Picture): sim.Picture => {
          if (typeof p !== "string") {
            const k = PLAIN.indexOf(p.shape);
            return k < 0 ? p : { ...p, shape: names[i][k] };
          }
          const rows = p.match(p.length === 4 ? /../g : /.../g) ?? [];
          return turnRows(rows, turn).join("");
        };
        return {
          kind,
          cells: cells.map(change),
          options: places[i].map((k) => change(options[k])),
          answer: places[i].indexOf(answer),
        };
      }),
    };
  },
};
