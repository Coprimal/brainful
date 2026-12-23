import {
  answersOf,
  type MatrixData,
  type Question,
} from "../../../core/types/matrix-sim.ts";
import { KINDS, type Rule, rulesOf } from "../../../core/types/matrix-solve.ts";

// The pure part of the matrix board: the picks, where to go next, and what a
// hint does. No DOM, no i18n.

/** The place of the picture picked for each question; null: none yet. */
export type Picks = readonly (number | null)[];

/** Option `n` picked for question `at`. */
export const picked = (picks: Picks, at: number, n: number): Picks =>
  picks.map((p, i) => (i === at ? n : p));

export const startOf = (d: MatrixData): Picks => d.questions.map(() => null);

/** The next question without an answer after `at`, round the end; or null. */
export function nextOpen(picks: Picks, at: number): number | null {
  const n = picks.length;
  const order = picks.map((_, i) => (at + 1 + i) % n);
  return order.find((i) => picks[i] === null) ?? null;
}

/** The round to hand in, once every question has an answer. */
export function submissionOf(picks: Picks): { picks: number[] } | null {
  const all = picks.filter((p) => p !== null);
  return all.length === picks.length ? { picks: all } : null;
}

/** How many questions have their right picture. */
export const rightOf = (d: MatrixData, picks: Picks): number =>
  answersOf(d).filter((answer, i) => picks[i] === answer).length;

/** A review's picks, only when they are all right; else none. */
export function reviewPicks(d: MatrixData, submission: unknown): Picks {
  const picks = (submission as { picks?: unknown } | null)?.picks;
  return Array.isArray(picks) &&
    picks.length === d.questions.length &&
    rightOf(d, picks) === picks.length
    ? picks
    : startOf(d);
}

/** The rule a hint tells: the hardest one to see. */
export const hintRule = (q: Question): Rule | undefined =>
  rulesOf(q).reduce<Rule | undefined>(
    (best, rule) =>
      best && KINDS.indexOf(best.kind) > KINDS.indexOf(rule.kind) ? best : rule,
    undefined,
  );

/** `rule` tells a rule of question `at`, `pick` puts its right picture in. */
export type Hint =
  { kind: "rule"; at: number } | { kind: "pick"; at: number; n: number };

/**
 * The next hint for the question shown, or for the first one after it that is
 * not right yet: its rule first, then its picture. Null when all are right.
 */
export function nextHint(
  d: MatrixData,
  picks: Picks,
  at: number,
  told: readonly number[],
): Hint | null {
  const answers = answersOf(d);
  const order = answers.map((_, i) => (at + i) % answers.length);
  const to = order.find((i) => picks[i] !== answers[i]);
  if (to === undefined) return null;
  return told.includes(to)
    ? { kind: "pick", at: to, n: answers[to] ?? 0 }
    : { kind: "rule", at: to };
}
