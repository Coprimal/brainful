import { z } from "zod";
import type { Level } from "../level.ts";
import type * as sim from "./cards-sim.ts";
import {
  COLORS,
  check,
  levelProblem,
  MAX_CARDS,
  MAX_RULES,
  MAX_SUM,
  PICKED,
  SHAPES,
} from "./cards-sim.ts";
import { solutions } from "./cards-solve.ts";
import type { VerifyResult } from "./common.ts";

export { direct, unique } from "./cards-solve.ts";

// The schema side of the cards type (Four Cards). The rules live in
// cards-sim.ts without zod, so the client view shares them without shipping
// zod. The zod bounds below only cap the work early; `levelProblem` is the
// authority and re-checks every bound.

const Color = z.enum(COLORS);
const Shape = z.enum(SHAPES);
const CardNumber = z.int().min(1).max(MAX_CARDS);

const Rule = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("sum"), n: z.int().min(1).max(MAX_SUM) }),
  z.strictObject({ kind: z.literal("span"), n: CardNumber }),
  z.strictObject({
    kind: z.literal("count"),
    of: z.union([Color, Shape, z.literal("even")]),
    n: z.int().min(0).max(PICKED),
  }),
  z.strictObject({
    kind: z.literal("at"),
    i: z.int().min(1).max(PICKED),
    is: z.union([Color, Shape, CardNumber]),
  }),
]);

export const schema = z
  .strictObject({
    cards: z.array(z.strictObject({ c: Color, s: Shape })).max(MAX_CARDS),
    rules: z.array(Rule).max(MAX_RULES),
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

/** The numbers of the four cards, rising. */
export const submissionSchema = z.strictObject({
  pick: z.array(CardNumber).length(PICKED),
});

export const allowsTimeLimit = false;

export type CardsData = z.infer<typeof schema>;
export type CardsSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly cards-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<CardsData, sim.CardsData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(data.data, sub.data.pick);
}

/** The first four cards that keep every rule, or null. */
export function solution(data: unknown): CardsSubmission | null {
  if (levelProblem(data)) return null;
  const pick = solutions(data as sim.CardsData, 1)[0];
  return pick ? { pick } : null;
}
