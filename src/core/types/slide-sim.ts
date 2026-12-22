import type { VerifyResult } from "./common.ts";

// The slide rules without zod (Sliding Tiles): the level guard, one move, the
// replay and the check, for both `slide.ts` (after its schema parse) and the
// client view, whose lazy chunk must not carry zod.
//
// A level is `rows` of the tiles 1 to n - 1 and the gap 0. The goal is always
// the same: the tiles in order, the gap last. A move names the tile that
// slides into the gap, so it must be beside it.

export const MIN_SIDE = 2;
export const MAX_SIDE = 4;
export const MAX_TILE = MAX_SIDE * MAX_SIDE - 1;
export const MAX_MOVES = 2_000;

/** A level's `data` once it has passed `slide.ts`'s schema. */
export type SlideData = { rows: number[][] };

/** The tile on each cell, row by row, 0 for the gap. */
export type Board = readonly number[];

export const boardOf = (d: SlideData): Board => d.rows.flat();

/** Whether every tile is on its own cell: tile n on cell n - 1. */
export const isSolved = (board: Board): boolean =>
  board.every((tile, i) => tile === (i + 1) % board.length);

/** Whether cells `a` and `b` of a board `w` wide share a side. */
export function nextTo(w: number, a: number, b: number): boolean {
  const dx = Math.abs((a % w) - (b % w));
  const dy = Math.abs(Math.floor(a / w) - Math.floor(b / w));
  return dx + dy === 1;
}

/**
 * Whether the goal can be reached. Every move swaps the gap with a neighbour:
 * it flips the parity of the arrangement and moves the gap one step. So the
 * two parities must agree, and on a board of 2 x 2 and up that is enough.
 */
export function reachable(board: Board, w: number): boolean {
  const n = board.length;
  // The arrangement's parity is n minus its number of cycles.
  const seen = new Set<number>();
  let cycles = 0;
  for (let i = 0; i < n; i++) {
    if (seen.has(i)) continue;
    cycles++;
    for (let j = i; !seen.has(j); j = ((board[j] ?? 0) + n - 1) % n) {
      seen.add(j);
    }
  }
  const gap = board.indexOf(0);
  const home = w - 1 - (gap % w) + (n / w - 1 - Math.floor(gap / w));
  return (n - cycles) % 2 === home % 2;
}

/** Why `data` is not a playable level, or null. Cheap; never throws. */
export function levelProblem(data: unknown): string | null {
  if (typeof data !== "object" || data === null) return "not-an-object";
  const { rows } = data as { rows?: unknown };
  const size = (a: unknown): a is unknown[] =>
    Array.isArray(a) && a.length >= MIN_SIDE && a.length <= MAX_SIDE;
  if (!size(rows) || !rows.every(size)) return "size";
  const w = rows[0]?.length ?? 0;
  if (rows.some((r) => r.length !== w)) return "size";
  const board = rows.flat();
  // As many cells as numbers, so each one once is each one there.
  if (board.some((_, i) => !board.includes(i))) return "not-each-tile-once";
  if (isSolved(board as number[])) return "already-solved";
  if (!reachable(board as number[], w)) return "unsolvable";
  return null;
}

/** The board after `tile` slides into the gap, or null when it can't. */
export function slide(board: Board, w: number, tile: number): Board | null {
  const at = board.indexOf(tile);
  const gap = board.indexOf(0);
  if (at < 0 || !nextTo(w, at, gap)) return null;
  const next = [...board];
  next[gap] = tile;
  next[at] = 0;
  return next;
}

/** The board after `moves`, or null when one of them can't be made. */
export function replay(d: SlideData, moves: readonly number[]): Board | null {
  const w = d.rows[0]?.length ?? 0;
  let board: Board | null = boardOf(d);
  for (const tile of moves) {
    board = slide(board, w, tile);
    if (!board) return null;
  }
  return board;
}

/** `verify` after parsing. */
export function check(d: SlideData, moves: readonly number[]): VerifyResult {
  if (moves.length > MAX_MOVES) return { ok: false, reason: "too-many-moves" };
  const board = replay(d, moves);
  if (!board) return { ok: false, reason: "not-beside-gap" };
  return isSolved(board) ? { ok: true } : { ok: false, reason: "not-in-order" };
}
