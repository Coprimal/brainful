import {
  after,
  type Board,
  boardOf,
  type Cells,
  type ChessData,
  isChecked,
  levelProblem,
  type Move,
  type Step,
  stepsOf,
} from "./chess-sim.ts";
import type { VerifyResult } from "./common.ts";

// The search of a chess level: whether White can force mate in a number of
// moves, how Black answers, and the check of a finished play. Black's answer
// is worked out the same way on the server and in the browser, so a play is
// White's moves alone.

/** Positions looked at before a search gives up. */
const BUDGET = 150_000;

/** Counts the positions one question may still look at. */
type Purse = { left: number; seen: Map<string, boolean> };
const purse = (): Purse => ({ left: BUDGET, seen: new Map() });

/** White, to move, mates within `n` moves whatever Black does. False when the
 * budget is spent (`left` is below 0 then). */
function wins(b: Board, cells: Cells, n: number, p: Purse): boolean {
  if (n <= 0) return false;
  const key = `${n}${cells.join("")}`;
  const known = p.seen.get(key);
  if (known !== undefined) return known;
  const won = stepsOf(b, cells, "white").some((s) =>
    holds(b, after(b, cells, s), n - 1, p),
  );
  p.seen.set(key, won);
  return won;
}

/** Black, to move, is mated now or within `n` more moves of White. */
function holds(b: Board, cells: Cells, n: number, p: Purse): boolean {
  if (--p.left < 0) return false;
  const checked = isChecked(b, cells, "black");
  // With no move left only a check can be the mate.
  if (n === 0 && !checked) return false;
  const steps = stepsOf(b, cells, "black");
  if (steps.length === 0) return checked;
  return n > 0 && steps.every((s) => wins(b, after(b, cells, s), n, p));
}

/** White's moves that force mate within `n` moves; "unknown" when the budget
 * is spent. */
export function keys(b: Board, cells: Cells, n: number): Step[] | "unknown" {
  const p = purse();
  const out = stepsOf(b, cells, "white").filter((s) =>
    holds(b, after(b, cells, s), n - 1, p),
  );
  return p.left < 0 ? "unknown" : out;
}

/** The fewest moves White needs to force mate, up to `most`; null when that
 * is not enough, or not certain. */
export function mateIn(b: Board, cells: Cells, most: number): number | null {
  for (let n = 1; n <= most; n++) {
    const found = keys(b, cells, n);
    if (found === "unknown") return null;
    if (found.length > 0) return n;
  }
  return null;
}

const WORTH = ".pnbrq";
const worthOf = (piece = ".") => WORTH.indexOf(piece.toLowerCase());

/**
 * Black's answer when White has `n` moves left: the one that holds out the
 * longest, then the one that takes the most, then the first one. Null when
 * Black has no move. Never change the choice: the plays players have handed in
 * are only White's moves, and would no longer end in mate.
 */
export function answer(b: Board, cells: Cells, n: number): Step | null {
  let best: { step: Step; rank: number } | null = null;
  const p = purse();
  for (const step of stepsOf(b, cells, "black")) {
    const then = after(b, cells, step);
    let long = 1;
    while (long <= n && !wins(b, then, long, p)) long++;
    const rank = long * WORTH.length + worthOf(cells[step.to]);
    if (!best || rank > best.rank) best = { step, rank };
  }
  return best?.step ?? null;
}

/** How a play stands: White's and Black's moves in turn, the board after. */
export type Play = {
  line: readonly Step[];
  cells: Cells;
  /** open: White is to move; mate; draw: Black can't move and is not in
   * check; over: White has no move left. */
  state: "open" | "mate" | "draw" | "over";
};

export const begin = (b: Board): Play => ({
  line: [],
  cells: b.start,
  state: "open",
});

/** The play after one move of White, before Black's answer (`state` is "open"
 * when there is one). */
export function moved(b: Board, play: Play, step: Step): Play {
  const cells = after(b, play.cells, step);
  const line = [...play.line, step];
  if (stepsOf(b, cells, "black").length > 0)
    return { line, cells, state: "open" };
  return { line, cells, state: isChecked(b, cells, "black") ? "mate" : "draw" };
}

/** The moves White has left after `line`. */
export const movesLeft = (b: Board, line: readonly Step[]): number =>
  b.limit - Math.ceil(line.length / 2);

/** The play after Black's answer to it; the same one when none is due. */
export function answered(b: Board, play: Play): Play {
  if (play.line.length % 2 === 0) return play;
  const n = movesLeft(b, play.line);
  const step = play.state === "open" ? answer(b, play.cells, n) : null;
  if (!step) return play;
  const cells = after(b, play.cells, step);
  const line = [...play.line, step];
  const isOver = n === 0 || stepsOf(b, cells, "white").length === 0;
  return { line, cells, state: isOver ? "over" : "open" };
}

/** The play White's moves lead to, with Black's answers between them; null
 * when one of them is no move. */
export function playOf(b: Board, moves: readonly Move[]): Play | null {
  let play = begin(b);
  for (const [from, to] of moves) {
    play = answered(b, play);
    if (play.state !== "open") return null;
    const step = stepsOf(b, play.cells, "white").find(
      (s) => s.from === from && s.to === to,
    );
    if (!step) return null;
    play = moved(b, play, step);
  }
  return play;
}

/** Whether White's moves end in mate, in the moves the level gives. */
export function check(b: Board, moves: readonly Move[]): VerifyResult {
  if (moves.length > b.limit) return { ok: false, reason: "too-many-moves" };
  const play = playOf(b, moves);
  if (!play) return { ok: false, reason: "not-a-move" };
  return play.state === "mate"
    ? { ok: true }
    : { ok: false, reason: "no-mate" };
}

/** White's next move on a shortest way to mate, or null when there is none. */
export function best(b: Board, cells: Cells, n: number): Step | null {
  const fewest = mateIn(b, cells, n);
  if (fewest === null) return null;
  const found = keys(b, cells, fewest);
  return found === "unknown" ? null : (found[0] ?? null);
}

/** Checks a beginner has to look through on an easy board, at most. */
const MOST_CHECKS = 4;

/** Easy: mate in one move, and few moves give check at all. */
export function direct(data: unknown): boolean {
  if (levelProblem(data)) return false;
  const b = boardOf(data as ChessData);
  if (b.limit !== 1) return false;
  const checks = stepsOf(b, b.start, "white").filter((s) =>
    isChecked(b, after(b, b.start, s), "black"),
  );
  return checks.length <= MOST_CHECKS;
}
