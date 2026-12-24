import {
  answersOf,
  MAX_NUMBER,
  type Row,
  type SequenceData,
} from "../../../core/types/sequence-sim.ts";
import {
  IN_STEPS,
  type Rule,
  ruleOf,
  stepsOf,
} from "../../../core/types/sequence-solve.ts";

// The pure part of the "sequence" board: typing the numbers, where to go
// next, and what a hint does. No DOM, no i18n.

/** What is typed for each row; "" is an empty box. */
export type Typed = readonly string[];

export const startOf = (d: SequenceData): Typed => d.rows.map(() => "");

const DIGITS = String(MAX_NUMBER).length;

/** The number with one more digit, or with `over` a new number that starts
 * with it; the same text when it takes no more. */
export function type(digits: string, n: number, over = false): string {
  if (over || digits === "0") return String(n);
  return digits.length >= DIGITS ? digits : digits + n;
}

export const put = (typed: Typed, at: number, digits: string): Typed =>
  typed.map((t, i) => (i === at ? digits : t));

/** The first row without a number from `at` on, round the end; or null. */
export function nextOpen(typed: Typed, at: number): number | null {
  const order = typed.map((_, i) => (at + i) % typed.length);
  return order.find((i) => typed[i] === "") ?? null;
}

/** The round to hand in, once every row has a number. */
export const submissionOf = (typed: Typed): { numbers: number[] } | null =>
  typed.every((t) => t !== "") ? { numbers: typed.map(Number) } : null;

const isRight = (row: Row | undefined, digits: string | undefined): boolean =>
  row !== undefined && digits === String(row.next);

/** How many rows have their right number. */
export const rightOf = (d: SequenceData, typed: Typed): number =>
  d.rows.filter((row, i) => isRight(row, typed[i])).length;

/** A review's numbers, only when they are all right; else none. */
export function reviewTyped(d: SequenceData, submission: unknown): Typed {
  const numbers = (submission as { numbers?: unknown } | null)?.numbers;
  if (!Array.isArray(numbers) || numbers.length !== d.rows.length)
    return startOf(d);
  const typed = numbers.map(String);
  return rightOf(d, typed) === typed.length ? typed : startOf(d);
}

/** What helps with a row: its steps where they show the rule, else the rule
 * in words. */
export type Clue = { steps: number[] } | { rule: Rule } | null;

export function clueOf(row: Row): Clue {
  const rule = ruleOf(row.shown);
  if (!rule) return null;
  return IN_STEPS.includes(rule.kind)
    ? { steps: stepsOf(row.shown) }
    : { rule };
}

/** `tell` shows the clue of row `at`, `put` writes its right number. */
export type Hint =
  { kind: "tell"; at: number } | { kind: "put"; at: number; digits: string };

/**
 * The next hint for the row chosen, or for the first one after it that is not
 * right yet: its clue first, then its number. Null when all are right.
 */
export function nextHint(
  d: SequenceData,
  typed: Typed,
  at: number,
  told: readonly number[],
): Hint | null {
  const order = d.rows.map((_, i) => (at + i) % d.rows.length);
  const to = order.find((i) => !isRight(d.rows[i], typed[i]));
  if (to === undefined) return null;
  return told.includes(to)
    ? { kind: "put", at: to, digits: String(answersOf(d)[to]) }
    : { kind: "tell", at: to };
}
