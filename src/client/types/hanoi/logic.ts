import {
  after,
  canMove,
  check,
  type HanoiData,
  MAX_MOVES,
  type Move,
  PEGS,
  type State,
  shortest,
  topOf,
} from "../../../core/types/hanoi-sim.ts";

// The pure part of the hanoi board: which disc stands where after the moves so
// far, where that is on the picture, and the hint. No DOM, no i18n.

export type { HanoiData, Move, State };
export { after, canMove, MAX_MOVES, PEGS, shortest, topOf };

export const stateAfter = (start: State, moves: readonly Move[]): State =>
  moves.reduce(after, start);

export const isSolved = (d: HanoiData, moves: readonly Move[]): boolean =>
  check(d, moves).ok;

/** Whether disc `k` and every larger one stand as in the goal. */
export const isSettled = (s: State, goal: State, k: number): boolean =>
  s.slice(k) === goal.slice(k);

/** The discs on a peg, the smallest first. */
export const discsOn = (s: State, peg: number): number[] =>
  [...s].flatMap((c, k) => (c === String(peg) ? k : []));

/** A review's moves, only when verify accepts them; else none. */
export function reviewMoves(d: HanoiData, submission: unknown): Move[] {
  const moves = (submission as { moves?: unknown } | null)?.moves;
  if (!Array.isArray(moves)) return [];
  const isPeg = (p: unknown): p is number => p === 0 || p === 1 || p === 2;
  const all = moves.flatMap((m): Move[] =>
    Array.isArray(m) && isPeg(m[0]) && isPeg(m[1]) ? [[m[0], m[1]]] : [],
  );
  return all.length === moves.length && isSolved(d, all) ? all : [];
}

/** The moves after a hint: one more on a shortest way from here. When the
 * moves that may be handed in would run out on the way, back to the start. */
export function nextHint(
  d: HanoiData,
  moves: readonly Move[],
): { moves: readonly Move[]; kind: "move" | "back" } {
  const way = shortest(stateAfter(d.start, moves), d.goal);
  return moves.length + way.length > MAX_MOVES
    ? { moves: [], kind: "back" }
    : { moves: [...moves, ...way.slice(0, 1)], kind: "move" };
}

// The picture, in units: three columns side by side; from the top, the air
// where a lifted disc hangs, the pegs, and the bar they stand on.

export type Pt = { x: number; y: number };

/** The width of a peg's column, and of the whole. */
export const COL = 2.4;
export const W = PEGS * COL;
/** How thick a disc and the bar are. */
export const DISC = 0.5;
export const BAR = 0.34;
/** The middle of a lifted disc, and where the pegs begin. */
export const AIR = 0.32;
export const PEG_TOP = 0.72;

/** The top of the bar, with `n` discs. */
export const barOf = (n: number): number => PEG_TOP + 0.3 + n * DISC;
export const heightOf = (n: number): number => barOf(n) + BAR;
export const pegX = (peg: number): number => (peg + 0.5) * COL;
export const widthOf = (k: number, n: number): number =>
  0.9 + (k * 1.25) / (n - 1);

/** The middle of disc `k` where it would lie on `peg` (its own by default). */
export function placeOf(s: State, k: number, peg = Number(s[k])): Pt {
  const under = discsOn(s, peg).filter((j) => j > k).length;
  return { x: pegX(peg), y: barOf(s.length) - (under + 0.5) * DISC };
}

/** The peg whose column a point is in or beside; null far above or below. */
export function pegAt({ x, y }: Pt, n: number): number | null {
  if (y < -1 || y > heightOf(n) + 1) return null;
  return Math.min(Math.max(Math.floor(x / COL), 0), PEGS - 1);
}
