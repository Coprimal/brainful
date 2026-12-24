import { answersOf, type SliceData } from "../../../core/types/slice-sim.ts";

// The pure part of Slices: the picks and what a hint does. No DOM, no i18n.

/** The option picked for each question. */
export type Picks = readonly (number | null)[];

export const startOf = (d: SliceData): Picks => d.rows.map(() => null);

export const picked = (picks: Picks, at: number, n: number): Picks =>
  picks.map((p, i) => (i === at ? n : p));

/** The round to hand in, once every question has a pick. */
export function submissionOf(picks: Picks): { picks: number[] } | null {
  const all = picks.filter((p) => p !== null);
  return all.length === picks.length ? { picks: all } : null;
}

/** How many questions have their right option. */
export const rightOf = (d: SliceData, picks: Picks): number =>
  answersOf(d).filter((n, i) => n === picks[i]).length;

/** A review's picks, only when they are all right; else none. */
export function reviewPicks(d: SliceData, submission: unknown): Picks {
  const picks = (submission as { picks?: unknown } | null)?.picks;
  if (!Array.isArray(picks) || picks.length !== d.rows.length)
    return startOf(d);
  return rightOf(d, picks) === picks.length ? picks : startOf(d);
}

/** How much of a cut hints have shown. */
export const WHOLE = 0;
/** The line where the plane meets the solid. */
export const LINE = 1;
/** The front half is away. */
export const OPEN = 2;

/** `show` takes solid `at` to `stage`, `pick` picks its right option. */
export type Hint =
  | { kind: "show"; at: number; stage: number }
  | { kind: "pick"; at: number; n: number };

/**
 * The next hint for the question shown, or for the first one after it that is
 * not right yet. Null when all are right.
 */
export function nextHint(
  d: SliceData,
  picks: Picks,
  at: number,
  stages: readonly number[],
): Hint | null {
  const right = answersOf(d);
  const order = right.map((_, i) => (at + i) % right.length);
  const to = order.find((i) => picks[i] !== right[i]);
  if (to === undefined) return null;
  const stage = stages[to] ?? WHOLE;
  return stage < OPEN
    ? { kind: "show", at: to, stage: stage + 1 }
    : { kind: "pick", at: to, n: right[to] as number };
}
