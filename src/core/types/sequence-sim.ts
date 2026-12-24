import type { VerifyResult } from "./common.ts";

// The sequence rules without zod (Next Number), for `sequence.ts` (after its
// schema parse), the rules in `sequence-solve.ts` and the client's view, whose
// lazy chunk must not carry zod: a level and the check.
//
// A level is a round of rows. Each shows some numbers that follow a rule; the
// player types the one that comes next.

export type Row = { shown: number[]; next: number };

/** A level's `data` once it has passed `sequence.ts`'s schema. */
export type SequenceData = { rows: Row[] };

export const MIN_ROWS = 3;
export const MAX_ROWS = 5;
/** With fewer numbers most rules cannot be told apart. */
export const MIN_SHOWN = 5;
export const MAX_SHOWN = 7;
/** Three digits; never below 0, for the number pad has no minus sign. */
export const MAX_NUMBER = 999;

const isNumber = (n: unknown): boolean =>
  Number.isInteger(n) && (n as number) >= 0 && (n as number) <= MAX_NUMBER;

function rowProblem(row: unknown): string | null {
  if (typeof row !== "object" || row === null) return "row";
  const { shown, next } = row as Record<string, unknown>;
  if (!Array.isArray(shown)) return "shown";
  if (shown.length < MIN_SHOWN || shown.length > MAX_SHOWN) return "shown";
  if (![...shown, next].every(isNumber)) return "number";
  return new Set(shown).size === 1 ? "all-alike" : null;
}

/**
 * Why `data` is not a playable level, or null when it is. Whether a row has
 * one answer is `unique`'s to say. Never throws.
 */
export function levelProblem(data: unknown): string | null {
  if (typeof data !== "object" || data === null || Array.isArray(data))
    return "not-an-object";
  const { rows } = data as Record<string, unknown>;
  if (!Array.isArray(rows)) return "rows";
  if (rows.length < MIN_ROWS || rows.length > MAX_ROWS) return "rows";
  for (const row of rows) {
    const problem = rowProblem(row);
    if (problem) return problem;
  }
  const texts = (rows as Row[]).map((r) => r.shown.join());
  return new Set(texts).size < rows.length ? "equal-rows" : null;
}

/** The right numbers, one per row. */
export const answersOf = (d: SequenceData): number[] =>
  d.rows.map((row) => row.next);

/** Whether every row got its next number. */
export function check(
  d: SequenceData,
  numbers: readonly number[],
): VerifyResult {
  if (numbers.length !== d.rows.length) return { ok: false, reason: "count" };
  return d.rows.every((row, i) => row.next === numbers[i])
    ? { ok: true }
    : { ok: false, reason: "wrong" };
}
