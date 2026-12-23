import {
  type Board,
  check,
  MAX_MOVES,
  type Move,
  type State,
  shortest,
} from "../../core/picture.ts";
import type { Cells } from "./moves.ts";

// The pure part of a board to make look like a picture (useTurns.ts): the
// turns the player made, the board after them, and the hint. No DOM, no i18n.

/** One go at `on` (a line, a block): `by` moves, the `+` way when over 0. */
export type Turn = { on: string; by: number };

/** The board's outline: a square with every cell open. */
export const cellsOf = (n: number): Cells => ({
  w: n,
  h: n,
  open: Array.from({ length: n * n }, () => true),
});

/** A drag this far (in moves) and let go still makes one. */
const NUDGE = 0.3;
/** Whole moves a drag of `d` moves stands for. */
export function snap(d: number): number {
  if (Math.abs(d) >= 1) return Math.round(d);
  return Math.abs(d) >= NUDGE ? Math.sign(d) : 0;
}

/** `k` moves are the same as so many, the short way round, when `n` of them
 * change nothing. */
export function fold(n: number, k: number): number {
  const m = ((k % n) + n) % n;
  return m > n / 2 ? m - n : m;
}

export const movesOf = (turns: readonly Turn[]): Move[] =>
  turns.flatMap(({ on, by }) =>
    Array.from(
      { length: Math.abs(by) },
      (): Move => `${on}${by > 0 ? "+" : "-"}`,
    ),
  );

export const stateAfter = (b: Board, turns: readonly Turn[]): State =>
  movesOf(turns).reduce(b.after, b.start);

export const isSolved = (b: Board, turns: readonly Turn[]): boolean =>
  check(b, movesOf(turns)).ok;

/** Whether the moves may still be handed in. */
export const fits = (turns: readonly Turn[]): boolean =>
  movesOf(turns).length <= MAX_MOVES;

const turnOf = (m: Move): Turn => ({
  on: m.slice(0, -1),
  by: m.endsWith("+") ? 1 : -1,
});

/** A review's turns, only when verify accepts them; else none. */
export function reviewTurns(b: Board, submission: unknown): Turn[] {
  const moves = (submission as { moves?: unknown } | null)?.moves;
  if (!Array.isArray(moves)) return [];
  const all = moves.flatMap((m) => b.moves.filter((p) => p === m).map(turnOf));
  return all.length === moves.length && isSolved(b, all) ? all : [];
}

/** The turns after a hint: one move more on a shortest way from here. When
 * the moves that may be handed in would run out, back to the start. */
export function nextHint(
  b: Board,
  turns: readonly Turn[],
): { turns: readonly Turn[]; kind: "move" | "back" } {
  const way = (shortest(b, stateAfter(b, turns)) ?? []).map(turnOf);
  return fits([...turns, ...way])
    ? { turns: [...turns, ...way.slice(0, 1)], kind: "move" }
    : { turns: [], kind: "back" };
}
