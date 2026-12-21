import {
  cellsOf,
  check,
  type LightsData,
  lit,
  MAX_TAPS,
  OFF,
  ON,
  replay,
} from "../../../core/types/lights-sim.ts";
import { solve } from "../../../core/types/lights-solve.ts";

// The pure part of the lanterns board. The tap list (cell indices, row-major,
// in the order played) is the one source of truth: the board is its replay
// from `start` (core `replay`, so the view and verify agree), undo pops it,
// and the submission is its [x, y] pairs. Also the tap cap and the hint (the
// first cell of the smallest tap set from the board now to the picture,
// within the taps left). No DOM, no i18n.

export type Board = readonly boolean[];

/** The board after `taps` (cell indices), from the level's start. */
export const boardOf = (d: LightsData, taps: readonly number[]): boolean[] =>
  replay(d, taps);

/** The picture to match. */
export const targetOf = (d: LightsData): boolean[] => lit(d.target);

/** Whether two boards light the same lanterns. */
export const same = (a: Board, b: Board): boolean =>
  a.length === b.length && a.every((v, i) => v === b[i]);

/** Whether `taps` turn the start into the picture. */
export const solvedBy = (d: LightsData, taps: readonly number[]): boolean =>
  same(boardOf(d, taps), targetOf(d));

/** The most taps a solution may use (verify caps uncapped levels too). */
export const capOf = (d: LightsData): number =>
  Math.min(d.maxTaps ?? MAX_TAPS, MAX_TAPS);

/** How many taps are left before the cap. */
export const tapsLeft = (d: LightsData, used: number): number =>
  Math.max(0, capOf(d) - used);

/** Whether the cap is reached: one more tap would be refused by verify. */
export const atCap = (d: LightsData, used: number): boolean =>
  tapsLeft(d, used) === 0;

/**
 * The taps with a tap on cell `i` added; the same list when the cap is
 * reached or `i` is off the board.
 */
export function addTap(
  d: LightsData,
  taps: readonly number[],
  i: number,
): readonly number[] {
  if (!Number.isInteger(i) || i < 0 || i >= d.w * d.h) return taps;
  if (atCap(d, taps.length)) return taps;
  return [...taps, i];
}

/** The submission for `taps`: their [x, y] pairs, in the order played. */
export const submissionOf = (d: LightsData, taps: readonly number[]) => ({
  taps: taps.map((i): [number, number] => [i % d.w, Math.floor(i / d.w)]),
});

/** A board as the level's text rows (`*` lit, `.` dark). */
export function rowsOf(d: LightsData, board: Board): string[] {
  return Array.from({ length: d.h }, (_, y) =>
    board
      .slice(y * d.w, (y + 1) * d.w)
      .map((v) => (v ? ON : OFF))
      .join(""),
  );
}

/** cell: tap this lantern next; stuck: no tap set fits the taps left. */
export type Hint = { kind: "cell"; i: number } | { kind: "stuck" };

/**
 * One hint from `board` after `used` taps: the first cell (reading order) of
 * the smallest tap set that turns it into the picture within the taps left,
 * or "stuck" when none fits. Null when the board already is the picture.
 */
export function hintFrom(
  d: LightsData,
  board: Board,
  used: number,
): Hint | null {
  if (same(board, targetOf(d))) return null;
  const left = tapsLeft(d, used);
  if (left === 0) return { kind: "stuck" };
  const set = solve({
    w: d.w,
    h: d.h,
    start: rowsOf(d, board),
    target: d.target,
    maxTaps: left,
  });
  const first = set?.[0];
  if (!first) return { kind: "stuck" };
  return { kind: "cell", i: first[1] * d.w + first[0] };
}

/** A solved submission's taps (cell indices), only when verify accepts
 * them; else no taps. */
export function reviewTaps(d: LightsData, submission: unknown): number[] {
  const taps = (submission as { taps?: unknown } | null)?.taps;
  if (!check(d, taps).ok) return [];
  return cellsOf(d, taps as unknown[]) ?? [];
}
