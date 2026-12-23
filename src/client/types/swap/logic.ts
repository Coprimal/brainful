import {
  after,
  type Board,
  boardOf,
  check,
  MAX_MOVES,
  type State,
  type Step,
  type SwapData,
  shortest,
  waysOn,
} from "../../../core/types/swap-sim.ts";
import { follow, type Game } from "../../board/moves.ts";

// The pure part of the swap board: what stands where after the moves so far,
// and the hint. No DOM, no i18n.

export type { Board, State, Step, SwapData };
export { boardOf, waysOn };

export const stateAfter = (b: Board, moves: readonly Step[]): State =>
  moves.reduce(after, b.start);

export type Kind = "a" | "b";
/** The kind of piece in cell `i`, or null. */
export const kindAt = (s: State, i: number): Kind | null =>
  s[i] === "a" || s[i] === "b" ? s[i] : null;

export const cellsOf = (s: State): number[] =>
  [...s].flatMap((_, i) => (kindAt(s, i) ? i : []));

const pairs = (moves: readonly Step[]) =>
  moves.map(({ from, to }): [number, number] => [from, to]);

export const isSolved = (b: Board, moves: readonly Step[]): boolean =>
  check(b, pairs(moves)).ok;

/** A review's moves, only when verify accepts them; else none. */
export function reviewMoves(b: Board, submission: unknown): Step[] {
  const moves = (submission as { moves?: unknown } | null)?.moves;
  if (!Array.isArray(moves)) return [];
  const all = moves.flatMap(
    (m) => b.steps.find((q) => q.from === m?.[0] && q.to === m?.[1]) ?? [],
  );
  return all.length === moves.length && isSolved(b, all) ? all : [];
}

/** The moves after a hint: one more on a shortest way from here. When the
 * moves that may be handed in would run out on the way, back to the start. */
export function nextHint(
  b: Board,
  moves: readonly Step[],
): { moves: readonly Step[]; kind: "move" | "back" } {
  const way = shortest(b, stateAfter(b, moves)) ?? [];
  return moves.length + way.length > MAX_MOVES
    ? { moves: [], kind: "back" }
    : { moves: [...moves, ...way.slice(0, 1)], kind: "move" };
}

/** The rules as the shared board asks for them. */
export const gameOf = (b: Board): Game<Step> => ({
  w: b.w,
  h: b.h,
  open: b.open,
  pieces: (moves) => follow(cellsOf(b.start), moves),
  ways: (moves) =>
    moves.length < MAX_MOVES ? waysOn(b, stateAfter(b, moves)) : [],
  solved: (moves) => isSolved(b, moves),
  review: (submission) => reviewMoves(b, submission),
  hint: (moves) => nextHint(b, moves),
});
