import {
  type Board,
  check,
  DIRS,
  type Dir,
  isGoal,
  land,
  MAX_MOVES,
  replay,
  solve,
} from "../../../core/types/jump-sim.ts";
import type { Cells } from "../../board/moves.ts";
import { swipeDir } from "../../board/steps.ts";

// The pure part of the leaping board. The move string is the one source of
// truth: the cells are its replay (core `replay`, so the view and verify
// agree), undo pops it and the submission is the string itself. No DOM, no
// i18n.

export type { Board, Dir };
export type Way = { dir: Dir; to: number };

/** The board as cells, for its drawing: an empty one, where no leap lands, is
 * a cell like the others, only without a number. */
export const cellsOf = (b: Board): Cells => ({
  w: b.w,
  h: b.h,
  open: b.far.map(() => true),
});

/** The cells the piece has been on, the start first; only the start when
 * `moves` are no play of this board. */
export const walkOf = (b: Board, moves: string): readonly number[] =>
  replay(b, moves) ?? [b.start];

/** Where the piece is after `moves`. */
export const whereOf = (b: Board, moves: string): number =>
  walkOf(b, moves).at(-1) ?? b.start;

/** Every leap from cell `at`. */
export const waysFrom = (b: Board, at: number): Way[] =>
  DIRS.map((dir) => ({ dir, to: land(b, at, dir) })).filter((w) => w.to >= 0);

/** The goal can no longer be reached from cell `at`. */
export const isDead = (b: Board, at: number): boolean => solve(b, at) === null;

/**
 * The play after one more leap, or null when it can't be made. The game has no
 * move limit but a submission does: a play that long is first cut to the
 * fewest leaps that lead to the same cell.
 */
export function leap(b: Board, moves: string, dir: Dir): string | null {
  const at = whereOf(b, moves);
  if (land(b, at, dir) < 0) return null;
  const before =
    moves.length < MAX_MOVES ? moves : (solve(b, b.start, at) ?? "");
  return before + dir;
}

/** One leap of a shortest way on; from a dead cell, back to the last cell the
 * goal can be reached from. */
export function nextHint(
  b: Board,
  moves: string,
): { moves: string; kind: "move" | "back" } {
  const on = solve(b, whereOf(b, moves));
  if (on !== null) return { moves: moves + on.slice(0, 1), kind: "move" };
  const last = walkOf(b, moves)
    .map((i) => !isDead(b, i))
    .lastIndexOf(true);
  return { moves: moves.slice(0, Math.max(0, last)), kind: "back" };
}

/** The cell under a point (board units), or -1 off the board; its rim counts
 * for the nearest cell. */
export function cellOf(b: Board, p: { x: number; y: number }): number {
  const near = (v: number, n: number) =>
    v < -RIM || v > n + RIM ? -1 : Math.min(n - 1, Math.max(0, Math.floor(v)));
  const [x, y] = [near(p.x, b.w), near(p.y, b.h)];
  return x < 0 || y < 0 ? -1 : y * b.w + x;
}

/** Room around the cells: PAD in Outline.tsx. */
const RIM = 0.2;
/** A drag shorter than this (in cells) is a tap. */
const SWIPE_MIN = 0.25;

/**
 * The leap a finger asks for that went down at `from` and is now at `to` (board
 * units): onto the marked cell under it, else a swipe's way. `dir` alone: a
 * swipe where the piece can't leap; null: neither.
 */
export function aimOf(
  b: Board,
  at: number,
  from: { x: number; y: number },
  to: { x: number; y: number },
): { dir: Dir; to: number } | null {
  const ways = waysFrom(b, at);
  const dir = swipeDir(to.x - from.x, to.y - from.y, SWIPE_MIN);
  const under = ways.find((w) => w.to === cellOf(b, to));
  // A swipe that began beside the piece says its way, wherever it ends.
  if (under && (!dir || cellOf(b, from) === at)) return under;
  return dir && { dir, to: ways.find((w) => w.dir === dir)?.to ?? -1 };
}

/** A review's moves, only when verify accepts them; else no moves. */
export function reviewMoves(b: Board, submission: unknown): string {
  if (typeof submission !== "object" || submission === null) return "";
  const { moves } = submission as { moves?: unknown };
  return typeof moves === "string" && check(b, moves).ok ? moves : "";
}

export { isGoal };
