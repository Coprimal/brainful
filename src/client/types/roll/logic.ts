import {
  type Board,
  check,
  type Dir,
  MAX_MOVES,
  replay,
  type State,
  startOf,
  step,
} from "../../../core/types/roll-sim.ts";
import { solve } from "../../../core/types/roll-solve.ts";

// The pure part of the die's board. The move string is the one source of
// truth: the state is its replay (core `replay`, so the view and verify
// agree), undo pops it and the submission is the string itself. No DOM, no
// i18n.

export type { Board, Dir, State };

/** The state after `moves`; the start when they are no play of this board. */
export const stateOf = (board: Board, moves: string): State =>
  replay(board, moves) ?? startOf(board);

/**
 * The play after one more roll, or null where there is no floor. The game has
 * no move limit but a submission does: a play that long is first cut to the
 * fewest rolls that lead to the same state.
 */
export function roll(
  board: Board,
  moves: string,
  state: State,
  dir: Dir,
): { moves: string; state: State } | null {
  const next = step(board, state, dir);
  if (!next) return null;
  const before =
    moves.length < MAX_MOVES
      ? moves
      : (solve(board, startOf(board), state) ?? "");
  return { moves: before + dir, state: next };
}

/** The next roll of a shortest way to the end from here. */
export const hintDir = (board: Board, state: State): Dir | null =>
  (solve(board, state)?.[0] as Dir | undefined) ?? null;

/** A review's moves, only when verify accepts them; else no moves. */
export function reviewMoves(board: Board, submission: unknown): string {
  if (typeof submission !== "object" || submission === null) return "";
  const { moves } = submission as { moves?: unknown };
  return typeof moves === "string" && check(board, moves).ok ? moves : "";
}
