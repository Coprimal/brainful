import {
  after,
  type Board,
  boardOf,
  check,
  countOf,
  type Jump,
  type Move,
  type Pegs,
  type PegsData,
  waysOn,
} from "../../../core/types/pegs-sim.ts";
import { finish } from "../../../core/types/pegs-solve.ts";
import { follow, type Game, type Piece } from "../../board/moves.ts";

// The pure part of the pegs board: which peg stands where after the jumps so
// far, when a position is lost, and the hint. No DOM, no i18n.

export type { Board, Jump, PegsData };
export { boardOf, countOf, waysOn };

export const pegsAfter = (b: Board, jumps: readonly Jump[]): Pegs =>
  jumps.reduce(after, b.pegs);

/** The pegs still on the board. */
export const piecesOf = (b: Board, jumps: readonly Jump[]): Piece[] =>
  follow(
    b.pegs.flatMap((on, i) => (on ? i : [])),
    jumps,
    (j) => j.over,
  );

/** The jumps the peg in hole `i` can make now. */
export const waysFrom = (b: Board, pegs: Pegs, i: number): Jump[] =>
  waysOn(b, pegs).filter((j) => j.from === i);

export const movesOf = (jumps: readonly Jump[]): Move[] =>
  jumps.map(({ from, to }) => [from, to]);

export const isSolved = (b: Board, jumps: readonly Jump[]): boolean =>
  check(b, movesOf(jumps)).ok;

/** A single peg can no longer be left from here, whatever the player does. */
export const isDead = (b: Board, jumps: readonly Jump[]): boolean =>
  finish(b, pegsAfter(b, jumps)) === null;

/** What the player is told, so that they need not play on: on a hard board
 * only that no jump is left. Telling it at once there would let them try and
 * undo the way to the end. */
export function isLost(b: Board, jumps: readonly Jump[], hard: boolean) {
  if (!hard) return isDead(b, jumps);
  const pegs = pegsAfter(b, jumps);
  return countOf(pegs) > 1 && waysOn(b, pegs).length === 0;
}

/** A review's jumps, only when verify accepts them; else none. */
export function reviewJumps(b: Board, submission: unknown): Jump[] {
  const moves = (submission as { moves?: unknown } | null)?.moves;
  if (!Array.isArray(moves)) return [];
  const jumps = moves.map((m) =>
    b.jumps.find((j) => j.from === m?.[0] && j.to === m?.[1]),
  );
  const all = jumps.flatMap((j) => j ?? []);
  return all.length === moves.length && isSolved(b, all) ? all : [];
}

/**
 * The jumps after a hint: one more on a way to the end, or, when there is no
 * way left, back to the last position that had one (`back`). A position the
 * search can't settle counts as lost: the hint then goes back further than it
 * had to, never on along a wrong way.
 */
export function nextHint(
  b: Board,
  jumps: readonly Jump[],
): { moves: readonly Jump[]; kind: "move" | "back" } {
  for (let n = jumps.length; n >= 0; n--) {
    const past = jumps.slice(0, n);
    const way = finish(b, pegsAfter(b, past));
    if (!Array.isArray(way)) continue;
    return n < jumps.length
      ? { moves: past, kind: "back" }
      : { moves: [...past, ...way.slice(0, 1)], kind: "move" };
  }
  return { moves: jumps, kind: "move" };
}

/** The rules as the shared board asks for them. */
export const gameOf = (b: Board, hard: boolean): Game<Jump> => ({
  w: b.w,
  h: b.h,
  open: b.open,
  pieces: (jumps) => piecesOf(b, jumps),
  ways: (jumps) => waysOn(b, pegsAfter(b, jumps)),
  solved: (jumps) => isSolved(b, jumps),
  review: (submission) => reviewJumps(b, submission),
  hint: (jumps) => nextHint(b, jumps),
  isLost: (jumps) => isLost(b, jumps, hard),
});
