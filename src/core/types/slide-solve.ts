import {
  type Board,
  boardOf,
  isSolved,
  levelProblem,
  nextTo,
  type SlideData,
  slide,
} from "./slide-sim.ts";

// Ways to the end of a slide board, for the solution, the hints and the level
// check. `inStages` always finds one, the way people do it: tile after tile,
// each kept in place from then on. It is not the shortest, so a board a few
// moves from done gets `nearest` instead.

/** A way this short is found as such (at most a few thousand boards). */
export const NEAR = 10;

const cellsOf = (board: Board) => [...board.keys()];

/** The fewest moves to the end, when `limit` are enough; else null. */
export function nearest(
  start: Board,
  w: number,
  limit = NEAR,
): number[] | null {
  const seen = new Set([start.join()]);
  let ring: { board: Board; moves: number[] }[] = [{ board: start, moves: [] }];
  for (let depth = 0; ring.length > 0; depth++) {
    const done = ring.find((s) => isSolved(s.board));
    if (done) return done.moves;
    if (depth === limit) return null;
    const next: typeof ring = [];
    for (const { board, moves } of ring) {
      const gap = board.indexOf(0);
      for (const c of cellsOf(board)) {
        if (!nextTo(w, c, gap)) continue;
        const tile = board[c] ?? 0;
        const after = slide(board, w, tile);
        const key = after?.join() ?? "";
        if (!after || seen.has(key)) continue;
        seen.add(key);
        next.push({ board: after, moves: [...moves, tile] });
      }
    }
    ring = next;
  }
  return null;
}

/**
 * The tiles to put in place together, in order: the rows from the top until
 * two are left, then the columns from the left, then the last three tiles.
 * The end of a row and a column of two only go in as a pair.
 */
function stages(w: number, h: number): number[][] {
  const out: number[][] = [];
  let top = 0;
  for (; h - top > 2; top++) {
    const row = Array.from({ length: w }, (_, x) => top * w + x + 1);
    for (const tile of row.slice(0, -2)) out.push([tile]);
    out.push(row.slice(-2));
  }
  const col = (x: number) => [top * w + x + 1, (top + 1) * w + x + 1];
  let left = 0;
  for (; w - left > 2; left++) out.push(col(left));
  out.push([...col(left), top * w + left + 2]);
  return out;
}

/** The fewest moves that bring `tiles` home and leave the `kept` cells be. */
function bring(
  board: Board,
  w: number,
  tiles: readonly number[],
  kept: ReadonlySet<number>,
): number[] | null {
  // Only the gap and these tiles matter: a few thousand places at most.
  const first = [0, ...tiles].map((t) => board.indexOf(t));
  const seen = new Set([first.join()]);
  const queue: { at: number[]; path: number[] }[] = [{ at: first, path: [] }];
  for (const { at, path } of queue) {
    if (tiles.every((t, k) => at[k + 1] === t - 1)) return path;
    const gap = at[0] ?? 0;
    for (const c of cellsOf(board)) {
      if (kept.has(c) || !nextTo(w, c, gap)) continue;
      const to = [c, ...at.slice(1).map((p) => (p === c ? gap : p))];
      const key = to.join();
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push({ at: to, path: [...path, c] });
    }
  }
  return null;
}

/** A way to the end of any solvable board, stage by stage. */
export function inStages(start: Board, w: number): number[] | null {
  const moves: number[] = [];
  const kept = new Set<number>();
  let board = start;
  for (const tiles of stages(w, start.length / w)) {
    const path = bring(board, w, tiles, kept);
    if (!path) return null;
    for (const c of path) {
      const tile = board[c] ?? 0;
      board = slide(board, w, tile) ?? board;
      moves.push(tile);
    }
    for (const t of tiles) kept.add(t - 1);
  }
  return isSolved(board) ? moves : null;
}

/** A way from `board` to the end; null when there is none. */
export const solve = (board: Board, w: number): number[] | null =>
  nearest(board, w) ?? inStages(board, w);

/** The most moves an easy level takes. */
const EASY_MOVES = 5;

/**
 * Whether a few moves of the plainest play solve the level: slide in the tile
 * that belongs where the gap is, again and again. No tile ever has to step
 * aside, so there is nothing to think ahead. Every easy level is like this.
 */
export function direct(data: unknown): boolean {
  if (levelProblem(data)) return false;
  const d = data as SlideData;
  const w = d.rows[0]?.length ?? 0;
  let board: Board | null = boardOf(d);
  for (let n = 0; board && n < EASY_MOVES && !isSolved(board); n++) {
    board = slide(board, w, board.indexOf(0) + 1);
  }
  return board !== null && isSolved(board);
}
