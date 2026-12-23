import type { VerifyResult } from "./common.ts";

// The rules of the recall type (Flashback) without zod, shared by the core
// and the client view. Round k lights k squares one after the other, and the
// player taps them in the same order. Squares are numbered from 0, row by row.

export type RecallData = {
  /** The grid is `size` x `size`. */
  size: number;
  /** The order of each round: one square, then two, and so on. */
  rounds: number[][];
};

export const MIN_SIZE = 3;
export const MAX_SIZE = 6;
export const MIN_ROUNDS = 3;
export const MAX_ROUNDS = 10;
export const MAX_TAPS = (MAX_ROUNDS * (MAX_ROUNDS + 1)) / 2;

// The pace, in ms: the board shows with it and `minSeconds` counts with it.
/** A square is lit, then dark before the next one. */
export const LIT_MS = 500;
export const GAP_MS = 200;
/** Before a round lights up, and after its last tap. */
export const LEAD_MS = 500;
export const REST_MS = 600;
/** What a tap of a quick player takes. */
const TAP_MS = 600;

/** What is wrong with a level, or null. */
export function levelProblem({ size, rounds }: RecallData): string | null {
  if (!Number.isInteger(size) || size < MIN_SIZE || size > MAX_SIZE)
    return `the grid is ${MIN_SIZE} to ${MAX_SIZE} squares wide`;
  if (rounds.length < MIN_ROUNDS || rounds.length > MAX_ROUNDS)
    return `a level has ${MIN_ROUNDS} to ${MAX_ROUNDS} rounds`;
  for (const [i, order] of rounds.entries()) {
    const name = `round ${i + 1}`;
    if (order.length !== i + 1) return `${name} needs ${i + 1} squares`;
    if (new Set(order).size !== order.length)
      return `${name} lights a square twice`;
    if (!order.every((c) => Number.isInteger(c) && c >= 0 && c < size * size))
      return `${name} lights a square off the grid`;
  }
  return null;
}

/** The right taps of all rounds, one after the other. */
export const tapsOf = (d: RecallData): number[] => d.rounds.flat();

export function check(d: RecallData, taps: readonly number[]): VerifyResult {
  const right = tapsOf(d);
  return taps.length === right.length && taps.every((c, i) => c === right[i])
    ? { ok: true }
    : { ok: false, reason: "order" };
}

/** An easy level stays well under the six squares most people can repeat. */
export const direct = (d: RecallData): boolean =>
  d.size === MIN_SIZE && d.rounds.length <= 4;

/** How long a round of `n` squares takes: shown, then tapped without a slip. */
export const roundMs = (n: number): number =>
  LEAD_MS + n * (LIT_MS + GAP_MS + TAP_MS) + REST_MS;

/** A perfect play and two more tries at the last round. */
export function minSeconds({ rounds }: RecallData): number {
  const play = rounds.reduce((ms, order) => ms + roundMs(order.length), 0);
  return Math.ceil((play + 2 * roundMs(rounds.length)) / 1000);
}
