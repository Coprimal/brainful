import {
  after,
  attacks,
  type Board,
  boardOf,
  type Cells,
  type ChessData,
  isChecked,
  kingOf,
  type Move,
  type Step,
  sideOf,
  stepsOf,
} from "../../../core/types/chess-sim.ts";
import {
  answered,
  begin,
  best,
  check,
  moved,
  movesLeft,
  type Play,
  playOf,
} from "../../../core/types/chess-solve.ts";

// The pure part of the chess board: which piece stands where after the moves so
// far, whose turn it is, undo and the hint. No DOM, no i18n.

export type { Board, Cells, ChessData, Play, Step };
export {
  answered,
  attacks,
  begin,
  boardOf,
  isChecked,
  kingOf,
  moved,
  movesLeft,
  stepsOf,
};

/** Where square i is, in cell units. */
export const spot = (b: Pick<Board, "w">, i: number) => ({
  x: i % b.w,
  y: Math.floor(i / b.w),
});

/** The colors of a chessboard: the square on White's left is dark. */
export function isDark(b: Pick<Board, "w" | "h">, i: number): boolean {
  const { x, y } = spot(b, i);
  return (x + b.h - 1 - y) % 2 === 0;
}

/** A piece by its own number (the square it began on), so that it can be
 * followed; one that was taken stays where it stood, `gone`. */
export type Man = { id: number; piece: string; at: number; gone: boolean };

/** The pieces after the moves of `line`, both sides'. */
export function menOf(b: Board, line: readonly Step[]): Man[] {
  let cells = b.start;
  let men = cells.flatMap((piece, i): Man[] =>
    sideOf(piece) ? [{ id: i, piece, at: i, gone: false }] : [],
  );
  for (const step of line) {
    cells = after(b, cells, step);
    men = men.map((m) => {
      if (m.gone) return m;
      if (m.at === step.to) return { ...m, gone: true };
      if (m.at !== step.from) return m;
      return { ...m, at: step.to, piece: cells[step.to] ?? m.piece };
    });
  }
  return men;
}

export const cellsAfter = (b: Board, line: readonly Step[]): Cells =>
  line.reduce((cells, step) => after(b, cells, step), b.start);

/** The play as it was after the first `n` moves, both sides' counted. */
export const backTo = (b: Board, play: Play, n: number): Play => {
  if (n >= play.line.length) return play;
  const line = play.line.slice(0, Math.max(0, n));
  return { line, cells: cellsAfter(b, line), state: "open" };
};

/** Black's answer is still to come. */
export const isBlackNext = (play: Play): boolean =>
  play.state === "open" && play.line.length % 2 === 1;

/** The moves White's piece on square `i` can make now. */
export const stepsFrom = (b: Board, play: Play, i: number): Step[] =>
  play.state === "open" && !isBlackNext(play)
    ? stepsOf(b, play.cells, "white").filter((s) => s.from === i)
    : [];

/** It ended without a mate. */
export const isLost = (play: Play): boolean =>
  play.state === "draw" || play.state === "over";

/** One move of White taken back, with Black's answer to it. */
export const undone = (b: Board, play: Play): Play =>
  backTo(b, play, play.line.length - (play.line.length % 2 || 2));

/** White's moves, as handed in. */
export const movesOf = (play: Play): Move[] =>
  play.line.flatMap(({ from, to }, i): Move[] =>
    i % 2 === 0 ? [[from, to]] : [],
  );

/** A review's play, only when verify accepts it; else the start. */
export function reviewPlay(b: Board, submission: unknown): Play {
  const moves = (submission as { moves?: unknown } | null)?.moves;
  if (!Array.isArray(moves) || !moves.every(Array.isArray)) return begin(b);
  if (!check(b, moves as unknown as Move[]).ok) return begin(b);
  return playOf(b, moves as unknown as Move[]) ?? begin(b);
}

/**
 * What a hint does when White is to move, or the play is lost: White's best
 * move, or, when mate can't be forced any more, back to the last position
 * where it could.
 */
export function nextHint(
  b: Board,
  play: Play,
): { kind: "move"; step: Step } | { kind: "back"; play: Play } {
  let past = play;
  for (;;) {
    const step =
      past.state === "open"
        ? best(b, past.cells, movesLeft(b, past.line))
        : null;
    if (step && past === play) return { kind: "move", step };
    if (step || past.line.length === 0) return { kind: "back", play: past };
    past = undone(b, past);
  }
}
