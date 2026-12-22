import {
  type Board,
  boardOf,
  check,
  MAX_MOVES,
  type SlideData,
  slide,
} from "../../../core/types/slide-sim.ts";
import { solve } from "../../../core/types/slide-solve.ts";
import { type Dir, target } from "../../board/steps.ts";

// The pure part of the sliding tiles board. The turns are the one source of
// truth: each is the tiles one tap, key or hint slid, in order; the board is
// their replay by the core's own `slide`, undo pops one, and the submission is
// all of them in a row. No DOM, no i18n.

export type { Board, SlideData };

/** The tiles that slid together, the one nearest the gap first. */
export type Turn = readonly number[];

export const widthOf = (d: SlideData): number => d.rows[0]?.length ?? 0;

/** The board after `moves` from `start`; moves that can't be made are left out. */
export function boardAfter(
  start: Board,
  w: number,
  moves: readonly number[],
): Board {
  return moves.reduce((b, tile) => slide(b, w, tile) ?? b, start);
}

/**
 * The tiles that a tap on cell `at` slides toward the gap: all from the gap
 * to that cell when they share a row or a column, else none.
 */
export function runTo(board: Board, w: number, at: number): Turn {
  const gap = board.indexOf(0);
  const sameRow = Math.floor(at / w) === Math.floor(gap / w);
  if (at === gap || (!sameRow && at % w !== gap % w)) return [];
  const step = Math.sign(at - gap) * (sameRow ? 1 : w);
  const run: number[] = [];
  for (let c = gap; c !== at; ) {
    c += step;
    run.push(board[c] ?? 0);
  }
  return run;
}

const BACK: Record<Dir, Dir> = { U: "D", D: "U", L: "R", R: "L" };

/** The tile that slides `dir` into the gap, if there is one. */
export function runBy(board: Board, w: number, dir: Dir): Turn {
  const c = target(w, board.length / w, board.indexOf(0), BACK[dir]);
  return c < 0 ? [] : [board[c] ?? 0];
}

/** A review's moves, only when verify accepts them; else no moves. */
export function reviewMoves(d: SlideData, submission: unknown): Turn {
  const moves = (submission as { moves?: unknown } | null)?.moves;
  if (!Array.isArray(moves)) return [];
  return check(d, moves).ok ? moves : [];
}

/**
 * The hints of one level. Each brings one more tile home for good: the lowest
 * number that still has to move on the way to the end. The rest of that way is
 * kept for the next hint, so following hints always ends solved, also when the
 * player went elsewhere in between.
 */
export function createHints(d: SlideData) {
  const w = widthOf(d);
  /** The moves to the end from each board where a hint stopped. */
  const ways = new Map<string, Turn>();

  const from = (board: Board): Turn => {
    const way = ways.get(board.join()) ?? solve(board, w) ?? [];
    if (way.length === 0) return [];
    const turn = way.slice(0, way.lastIndexOf(Math.min(...way)) + 1);
    ways.set(boardAfter(board, w, turn).join(), way.slice(turn.length));
    return turn;
  };

  /** The turns after a hint. */
  const next = (turns: readonly Turn[]): readonly Turn[] => {
    const made = turns.flat();
    const turn = from(boardAfter(boardOf(d), w, made));
    // No room for the way on: start over, where there always is.
    return made.length + turn.length > MAX_MOVES - ROOM
      ? [from(boardOf(d))]
      : [...turns, turn];
  };
  return { next };
}

/** Kept free by hints: more than any way to the end takes. */
const ROOM = 200;
