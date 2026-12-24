import {
  type Board,
  check,
  type Dir,
  heightOf,
  isSolved,
  MAX_MOVES,
  replay,
  type State,
  type Step,
  startOf,
  step,
} from "../../../core/types/climb-sim.ts";
import {
  HINT_BUDGET,
  positionKey,
  SOLVE_BUDGET,
  solve,
} from "../../../core/types/climb-solve.ts";

// The pure part of the Step Up board. The move string is the one source of
// truth: the state is its replay by the core, undo pops it and the submission
// is the string itself. Also the hints. No DOM, no i18n.

/** The states of a play; `moves` are always legal ones. */
export const statesOf = (board: Board, moves: string): State[] =>
  replay(board, moves).states;

/** The state after `moves`. */
export function stateOf(board: Board, moves: string): State {
  const states = statesOf(board, moves);
  return states[states.length - 1] ?? startOf(board);
}

/** What the last of `moves` did; null at the start. */
export function lastStep(board: Board, moves: string): Step["kind"] | null {
  if (moves === "") return null;
  const r = step(
    board,
    stateOf(board, moves.slice(0, -1)),
    moves.slice(-1) as Dir,
  );
  return "kind" in r ? r.kind : null;
}

/**
 * The play up to its last push or way down, the steps that can lose the game;
 * "" without one. Plain steps after it change nothing about that.
 */
export function lastRisk(board: Board, moves: string): string {
  const states = statesOf(board, moves);
  for (let n = states.length - 1; n > 0; n--) {
    const [a, b] = [states[n - 1] as State, states[n] as State];
    const isPush = a.crates !== b.crates;
    if (isPush || heightOf(board, b, b.at) < heightOf(board, a, a.at))
      return moves.slice(0, n);
  }
  return "";
}

/** True only when it is certain that no moves lead to the flag. */
export const isDead = (board: Board, state: State): boolean =>
  solve(board, state, HINT_BUDGET).kind === "none";

/** A review's moves, only when verify accepts them; else no moves. */
export function reviewMoves(board: Board, submission: unknown): string {
  if (typeof submission !== "object" || submission === null) return "";
  const { moves } = submission as { moves?: unknown };
  return typeof moves === "string" && check(board, moves).ok ? moves : "";
}

/** The play after a hint: `on` went on to the next push (or the flag), `back`
 * went back to an earlier position with a way on. */
export type Hint = { kind: "on" | "back"; moves: string };

/** A way to the flag: what is left of it at each position on it, by its key. */
type Way = Map<number, string>;

function wayOf(board: Board, state: State, moves: string): Way {
  const way: Way = new Map();
  let s = state;
  for (let n = 0; n < moves.length; n++) {
    way.set(positionKey(board, s), moves.slice(n));
    const r = step(board, s, moves[n] as Dir);
    if (!("state" in r)) break;
    s = r.state;
  }
  return way;
}

/**
 * The hints of one board. A position on the level's solution, or on the way
 * found last, takes what is left of it; any other is searched (HINT_BUDGET).
 * Where that finds nothing the hint goes back to the last position it does
 * find a way from: the start always is one, so hints always end on the flag.
 */
export function createHints(board: Board) {
  let first: Way | undefined;
  let second: Way = new Map();

  /** Finds the solution; called ahead of the first press. */
  const prepare = (): Way => {
    if (first) return first;
    const r = solve(board, startOf(board), SOLVE_BUDGET);
    first = wayOf(board, startOf(board), r.kind === "found" ? r.moves : "");
    return first;
  };
  const known = (state: State) => {
    const key = positionKey(board, state);
    return prepare().get(key) ?? second.get(key);
  };
  /** What is left to the flag; `none` when it is certain that nothing is. */
  const ask = (state: State): { left?: string; none?: true } => {
    const left = known(state);
    if (left !== undefined) return { left };
    const r = solve(board, state, HINT_BUDGET);
    if (r.kind === "none") return { none: true };
    if (r.kind === "unknown") return {};
    second = wayOf(board, state, r.moves);
    return { left: r.moves };
  };

  const back = (states: readonly State[], moves: string): Hint => {
    // Once lost a play stays lost, so the last step that was not is found by
    // halving. A search inside a click has to be short.
    let [won, lost] = [0, states.length - 1];
    if (ask(states[lost] as State).none) {
      while (lost - won > 1) {
        const mid = (won + lost) >> 1;
        if (ask(states[mid] as State).none) lost = mid;
        else won = mid;
      }
      if (ask(states[won] as State).left !== undefined)
        return { kind: "back", moves: moves.slice(0, won) };
    }
    for (let n = lost - 1; n > 0; n--)
      if (known(states[n] as State) !== undefined)
        return { kind: "back", moves: moves.slice(0, n) };
    return { kind: "back", moves: "" };
  };

  const next = (moves: string): Hint => {
    const states = statesOf(board, moves);
    let state = states[states.length - 1] as State;
    const { left } = ask(state);
    if (left === undefined) return back(states, moves);
    // No room left under MAX_MOVES: from the start there always is.
    if (moves.length + left.length > MAX_MOVES)
      return { kind: "back", moves: "" };
    let on = moves;
    for (const dir of left) {
      const r = step(board, state, dir as Dir);
      if (!("state" in r)) break;
      on += dir;
      state = r.state;
      if (r.kind === "push" || isSolved(board, state)) break;
    }
    return { kind: "on", moves: on };
  };

  return { prepare, next };
}
