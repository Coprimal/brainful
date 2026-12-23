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

// The pure part of the pegs board: which peg stands where after the jumps so
// far, where the keys go, when a position is lost, and the hint. No DOM, no
// i18n.

export type { Board, Jump, PegsData };
export { boardOf, countOf, waysOn };

/** Where cell i is, in cell units. */
export const spot = (b: Board, i: number) => ({
  x: i % b.w,
  y: Math.floor(i / b.w),
});

/** The hole at (x, y), or -1 where there is no board. */
export function holeAt(b: Board, x: number, y: number): number {
  if (x < 0 || y < 0 || x >= b.w || y >= b.h) return -1;
  const i = y * b.w + x;
  return b.open[i] ? i : -1;
}

export const pegsAfter = (b: Board, jumps: readonly Jump[]): Pegs =>
  jumps.reduce(after, b.pegs);

/** A peg by its own number (the cell it began on), so that it can be followed
 * from hole to hole, and the hole it is in. */
export type Piece = { id: number; at: number };

/** The pegs still on the board. */
export function piecesOf(b: Board, jumps: readonly Jump[]): Piece[] {
  let all = b.pegs.flatMap((on, i) => (on ? { id: i, at: i } : []));
  for (const j of jumps)
    all = all
      .filter((p) => p.at !== j.over)
      .map((p) => (p.at === j.from ? { ...p, at: j.to } : p));
  return all;
}

/** The jumps the peg in hole `i` can make now. */
export const waysFrom = (b: Board, pegs: Pegs, i: number): Jump[] =>
  waysOn(b, pegs).filter((j) => j.from === i);

const DIRS: Record<string, readonly [number, number]> = {
  ArrowUp: [0, -1],
  ArrowRight: [1, 0],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
};
export const isArrow = (key: string) => Object.hasOwn(DIRS, key);

/** The next hole an arrow goes to from `i`, over places with no board; the
 * same one when there is none that way. */
export function step(b: Board, i: number, key: string): number {
  const [dx, dy] = DIRS[key] ?? [0, 0];
  let { x, y } = spot(b, i);
  if (dx === 0 && dy === 0) return i;
  for (;;) {
    x += dx;
    y += dy;
    if (x < 0 || y < 0 || x >= b.w || y >= b.h) return i;
    const to = holeAt(b, x, y);
    if (to >= 0) return to;
  }
}

/** The jump an arrow stands for, for the peg in hole `i`. */
export function jumpBy(
  b: Board,
  pegs: Pegs,
  i: number,
  key: string,
): Jump | undefined {
  const [dx, dy] = DIRS[key] ?? [0, 0];
  return waysFrom(b, pegs, i).find((j) => j.over === i + dy * b.w + dx);
}

export const movesOf = (jumps: readonly Jump[]): Move[] =>
  jumps.map(({ from, to }) => [from, to]);

export const isSolved = (b: Board, jumps: readonly Jump[]): boolean =>
  check(b, movesOf(jumps)).ok;

/** A single peg can no longer be left from here, whatever the player does. */
export const isDead = (b: Board, jumps: readonly Jump[]): boolean =>
  finish(b, pegsAfter(b, jumps)) === null;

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
): { jumps: readonly Jump[]; kind: "jump" | "back" } {
  for (let n = jumps.length; n >= 0; n--) {
    const past = jumps.slice(0, n);
    const way = finish(b, pegsAfter(b, past));
    if (!Array.isArray(way)) continue;
    return n < jumps.length
      ? { jumps: past, kind: "back" }
      : { jumps: [...past, ...way.slice(0, 1)], kind: "jump" };
  }
  return { jumps, kind: "jump" };
}
