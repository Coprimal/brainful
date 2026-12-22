import {
  type Board,
  beside,
  check,
  type Dir,
  MAX_MOVES,
  replay,
  type State,
  startOf,
  step,
} from "../../../core/types/push-sim.ts";
import {
  HINT_BUDGET,
  positionKey,
  SOLVE_BUDGET,
  solve,
  walkTo,
} from "../../../core/types/push-solve.ts";

// The pure part of the crates board. The move string (U, D, L, R, every step
// in the order walked) is the one source of truth: the state is its replay
// (core `replay`, so the view and verify agree), undo pops it and the
// submission is the string itself. Also the hint: the next push of a known
// way to the end. No DOM, no i18n.

export type { Board, Dir, State };

/** The state after `moves`; the start when they are no play of this board. */
export function stateOf(board: Board, moves: string): State {
  const r = replay(board, moves);
  return "state" in r ? r.state : startOf(board);
}

/** What one step from `moves` does: the longer play, or why it can't. */
export type Stepped =
  | { moves: string; state: State }
  | { reason: "wall" | "crate-blocked" | "too-many-moves" };

/** One step `dir` from the play `moves` (whose state is `state`). */
export function walk(
  board: Board,
  moves: string,
  state: State,
  dir: Dir,
): Stepped {
  if (moves.length >= MAX_MOVES) return { reason: "too-many-moves" };
  const r = step(board, state, dir);
  return "state" in r ? { moves: moves + dir, state: r.state } : r;
}

/** True only when it is certain that no moves solve the board from `state`. */
export function isDead(board: Board, state: State): boolean {
  return solve(board, state, HINT_BUDGET).kind === "none";
}

/** A review's moves, only when verify accepts them; else no moves. */
export function reviewMoves(board: Board, submission: unknown): string {
  if (typeof submission !== "object" || submission === null) return "";
  const moves = (submission as { moves?: unknown }).moves;
  if (typeof moves !== "string") return "";
  return check(board, moves).ok ? moves : "";
}

/** The next push of a position: the crate on `crate` moves one cell `dir`. */
type Push = { crate: number; dir: Dir };
/** A way to the end: the next push of each position on it, by its key. */
type Way = Map<string, Push>;

/** The way that `moves`, played from `state`, take to the end. */
function wayOf(board: Board, state: State, moves: string): Way {
  const way: Way = new Map();
  let s = state;
  for (const c of moves) {
    const r = step(board, s, c as Dir);
    if (!("state" in r)) break;
    if (r.pushed >= 0) {
      way.set(positionKey(board, s), { crate: r.pushed, dir: c as Dir });
    }
    s = r.state;
  }
  return way;
}

const BACK: Record<Dir, Dir> = { U: "D", D: "U", L: "R", R: "L" };

/** The play after a hint: `push` made the next push, `back` went back to an
 * earlier position that has a known way on. */
export type Hint = { kind: "push" | "back"; moves: string };

/**
 * The hints of one board. Two ways to the end are known: the level's own
 * solution, which begins at the start and is never dropped, and the latest
 * one found from a position off it. A position on either takes its next
 * push; any other is searched once (HINT_BUDGET positions). When that finds
 * nothing, or runs out, the hint goes back to the latest earlier position on
 * a known way: the start always is one, so following hints always ends
 * solved.
 */
export function createHints(board: Board) {
  let first: Way | undefined;
  let second: Way = new Map();

  /** Finds the solution; called ahead of the first press. */
  const prepare = (): Way => {
    if (first) return first;
    const start = startOf(board);
    const r = solve(board, start, SOLVE_BUDGET);
    first = wayOf(board, start, r.kind === "found" ? r.moves : "");
    return first;
  };

  const known = (state: State): Push | undefined => {
    const key = positionKey(board, state);
    return prepare().get(key) ?? second.get(key);
  };

  const next = (moves: string): Hint => {
    const state = stateOf(board, moves);
    let push = known(state);
    if (!push) {
      const r = solve(board, state, HINT_BUDGET);
      if (r.kind === "found") {
        second = wayOf(board, state, r.moves);
        push = known(state);
      }
    }
    if (push) {
      const behind = beside(board, push.crate, BACK[push.dir]);
      const steps = walkTo(board, state, behind);
      const longer = `${moves}${steps}${push.dir}`;
      if (steps !== null && longer.length <= MAX_MOVES) {
        return { kind: "push", moves: longer };
      }
      // No room left under MAX_MOVES: from the start there always is.
      return { kind: "back", moves: "" };
    }
    // The latest earlier position with a known way; else the start.
    const states = [startOf(board)];
    for (const c of moves) {
      const r = step(board, states[states.length - 1] as State, c as Dir);
      if (!("state" in r)) break;
      states.push(r.state);
    }
    for (let n = moves.length - 1; n > 0; n--) {
      if (known(states[n] as State)) {
        return { kind: "back", moves: moves.slice(0, n) };
      }
    }
    return { kind: "back", moves: "" };
  };

  return { prepare, next };
}
