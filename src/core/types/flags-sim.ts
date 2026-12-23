import type { VerifyResult } from "./common.ts";
import { COUNTRIES, LOOK_ALIKES, TWINS } from "./flags-countries.ts";

// The rules of the flags type (Flags): a round of countries, four answers
// each. Pure and without zod, shared by the server and the client view.

export const MIN_QUESTIONS = 5;
export const MAX_QUESTIONS = 20;
/** The wrong answers of a question; the country asked is the fourth. */
export const OTHERS = 3;

export type Question = { ask: string; others: string[] };
export type FlagsData = {
  /** What a question shows; the answers are the other of the two. */
  show: "name" | "flag";
  questions: Question[];
};

const pairIn = (codes: readonly string[], group: readonly string[]) =>
  group.filter((code) => codes.includes(code)).length > 1;

/** Some two of `codes` cannot be told apart by their flags. */
const hasTwins = (codes: readonly string[]) =>
  TWINS.some((pair) => pairIn(codes, pair));

/** Some two of `codes` have flags that are easily mixed up. */
export const hasLookAlikes = (codes: readonly string[]): boolean =>
  LOOK_ALIKES.some((group) => pairIn(codes, group));

export const answersOf = (q: Question): string[] => [q.ask, ...q.others];

/** Why `d` is not a level, or null. Its shape is checked by the schema. */
export function levelProblem(d: FlagsData): string | null {
  const n = d.questions.length;
  if (n < MIN_QUESTIONS || n > MAX_QUESTIONS)
    return `a round has ${MIN_QUESTIONS} to ${MAX_QUESTIONS} questions`;
  if (new Set(d.questions.map((q) => q.ask)).size !== n)
    return "a country is asked twice";
  for (const q of d.questions) {
    const codes = answersOf(q);
    const unknown = codes.find((code) => !COUNTRIES.has(code));
    if (unknown !== undefined) return `unknown country "${unknown}"`;
    if (new Set(codes).size !== OTHERS + 1)
      return `"${q.ask}" needs ${OTHERS} other countries`;
    if (hasTwins(codes))
      return `the answers for "${q.ask}" hold two flags that look the same`;
  }
  return null;
}

/** One pick for each question, in the level's order. */
export function check(d: FlagsData, picks: readonly string[]): VerifyResult {
  return {
    ok:
      picks.length === d.questions.length &&
      d.questions.every((q, i) => q.ask === picks[i]),
  };
}

/** Well-known flags only, none beside one it could be taken for. */
export const direct = (d: FlagsData): boolean =>
  d.questions.every(
    (q) => COUNTRIES.get(q.ask) === 1 && !hasLookAlikes(answersOf(q)),
  );
