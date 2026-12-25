import { z } from "zod";
import type { Level } from "../level.ts";
import type { Exam } from "../vary.ts";
import type { VerifyResult } from "./common.ts";
import type * as sim from "./river-sim.ts";
import {
  check,
  KINDS,
  levelProblem,
  MAX_BOAT,
  MAX_PAIRS,
  MAX_TRIPS,
  MIN_BOAT,
} from "./river-sim.ts";
import { shortest } from "./river-solve.ts";

export { direct } from "./river-solve.ts";

// The schema side of the river type (River Crossing). The rules live in
// river-sim.ts without zod, so the client view shares them without shipping
// zod. The zod bounds below only cap the work early; `levelProblem` is the
// authority and re-checks every bound.

const Kind = z.enum(KINDS);

export const schema = z
  .strictObject({
    who: z.array(Kind).max(KINDS.length),
    rowers: z.array(Kind).max(KINDS.length),
    boat: z.int().min(MIN_BOAT).max(MAX_BOAT),
    unsafe: z.array(z.tuple([Kind, Kind])).max(MAX_PAIRS),
  })
  .superRefine((d, ctx) => {
    const problem = levelProblem(d);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });

/** Who is in the boat on each trip: over, back, over... */
export const submissionSchema = z.strictObject({
  trips: z.array(z.array(Kind).max(MAX_BOAT)).max(MAX_TRIPS),
});

export const allowsTimeLimit = false;

export type RiverData = z.infer<typeof schema>;
export type RiverSubmission = z.infer<typeof submissionSchema>;

// The parsed shape must stay exactly river-sim's plain type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameShapes: [Same<RiverData, sim.RiverData>] = [true];
void sameShapes;

export function verify(level: Level, submission: unknown): VerifyResult {
  const data = schema.safeParse(level.data);
  if (!data.success) return { ok: false, reason: "invalid-level" };
  const sub = submissionSchema.safeParse(submission);
  if (!sub.success) return { ok: false, reason: "invalid-submission" };
  return check(data.data, sub.data.trips);
}

/** The fewest trips that solve the level, or null when it can't be done. */
export function solution(data: unknown): RiverSubmission | null {
  if (levelProblem(data)) return null;
  const trips = shortest(data as sim.RiverData);
  return trips && trips.length <= MAX_TRIPS ? { trips } : null;
}

const PEOPLE: readonly sim.Kind[] = ["man", "woman", "child"];
const OTHERS = KINDS.filter((k) => !PEOPLE.includes(k));

export const exam: Exam = {
  seconds: [150, 310, 510],
  // Banks have no sides to turn; the names change, people only with people.
  turns: () => [0],
  vary(data, _turn, shuffled) {
    const { who, rowers, boat, unsafe } = data as RiverData;
    const people = shuffled(PEOPLE);
    const others = shuffled(OTHERS);
    const rename = (k: sim.Kind) =>
      PEOPLE.includes(k)
        ? people[PEOPLE.indexOf(k)]
        : others[OTHERS.indexOf(k)];
    return {
      who: shuffled(who).map(rename),
      rowers: rowers.map(rename),
      boat,
      unsafe: unsafe.map((pair) => pair.map(rename)),
    };
  },
};
