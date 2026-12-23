import {
  after,
  type Board,
  boardOf,
  check,
  lineOf,
  MAX_MOVES,
  type Push,
  type ShiftData,
  type State,
  shortest,
} from "../../../core/types/shift-sim.ts";
import type { Cells } from "../../board/moves.ts";

// The pure part of the shift board: how far a drag pushes a line, the board
// after the turns so far, and the hint. No DOM, no i18n.

export type { Board, ShiftData, State };
export { boardOf, lineOf };

/** One go at a line (`r0`, `c2`): `by` cells, right or down when over 0. */
export type Turn = { line: string; by: number };

export const isRow = (line: string) => line[0] === "r";

/** The board's outline: a square with every cell open. */
export const cellsOf = (n: number): Cells => ({
  w: n,
  h: n,
  open: Array.from({ length: n * n }, () => true),
});

/** A drag this far (in cells) and let go still pushes by one. */
const NUDGE = 0.3;
/** Whole cells a drag of `d` cells stands for. */
export function snap(d: number): number {
  if (Math.abs(d) >= 1) return Math.round(d);
  return Math.abs(d) >= NUDGE ? Math.sign(d) : 0;
}

/** `k` cells on is the same as so many, the short way round. */
export function fold(n: number, k: number): number {
  const m = ((k % n) + n) % n;
  return m > n / 2 ? m - n : m;
}

export const pushesOf = (turns: readonly Turn[]): Push[] =>
  turns.flatMap(({ line, by }) =>
    Array.from(
      { length: Math.abs(by) },
      () => `${line}${by > 0 ? "+" : "-"}` as Push,
    ),
  );

export const stateAfter = (b: Board, turns: readonly Turn[]): State =>
  pushesOf(turns).reduce((s, p) => after(b.n, s, p), b.start);

export const isSolved = (b: Board, turns: readonly Turn[]): boolean =>
  check(b, pushesOf(turns)).ok;

/** Whether the pushes may still be handed in. */
export const fits = (turns: readonly Turn[]): boolean =>
  pushesOf(turns).length <= MAX_MOVES;

const turnOf = (p: Push): Turn => ({
  line: p.slice(0, 2),
  by: p[2] === "+" ? 1 : -1,
});

/** A review's turns, only when verify accepts them; else none. */
export function reviewTurns(b: Board, submission: unknown): Turn[] {
  const moves = (submission as { moves?: unknown } | null)?.moves;
  if (!Array.isArray(moves)) return [];
  const all = moves.flatMap((m) => b.pushes.filter((p) => p === m).map(turnOf));
  return all.length === moves.length && isSolved(b, all) ? all : [];
}

/** The turns after a hint: one push more on a shortest way from here. When
 * the pushes that may be handed in would run out, back to the start. */
export function nextHint(
  b: Board,
  turns: readonly Turn[],
): { turns: readonly Turn[]; kind: "move" | "back" } {
  const way = (shortest(b, stateAfter(b, turns)) ?? []).map(turnOf);
  return fits([...turns, ...way])
    ? { turns: [...turns, ...way.slice(0, 1)], kind: "move" }
    : { turns: [], kind: "back" };
}
