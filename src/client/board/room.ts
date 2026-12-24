import {
  checkRoom,
  HINT_BUDGET,
  MAX_MOVES,
  moveOf,
  type RoomGame,
  replayRoom,
  SOLVE_BUDGET,
  search,
} from "../../core/room.ts";

// The pure part of RoomBoard, for any game in a room. The move string is the
// one source of truth: the state is its replay by the core, undo pops it and
// the submission is the string itself. Also the hints. No DOM, no i18n.

/** The state after `moves`. */
export function stateOf<State>(game: RoomGame<State>, moves: string): State {
  const { states } = replayRoom(game, moves);
  return states[states.length - 1] as State;
}

/** A review's moves, only when verify accepts them; else no moves. */
export function reviewMoves<State>(
  game: RoomGame<State>,
  submission: unknown,
): string {
  if (typeof submission !== "object" || submission === null) return "";
  const { moves } = submission as { moves?: unknown };
  return typeof moves === "string" && checkRoom(game, moves).ok ? moves : "";
}

/** The play after a hint: `on` went on to the next use or goal (or won),
 * `back` went back to an earlier position with a way on. */
export type Hint = { kind: "on" | "back"; moves: string };

/** A way to win: what is left of it at each position on it, by its key. */
type Way = Map<string | number, string>;

/**
 * The hints of one game, and where a play is lost. A position on the level's
 * solution, or on the way found last, takes what is left of it; any other is
 * searched (HINT_BUDGET). Where that finds nothing a hint goes back to the last
 * position it does find a way from: the start always is one.
 */
export function createHints<State>(game: RoomGame<State>) {
  let first: Way | undefined;
  let second: Way = new Map();
  /** Positions with no way on, for certain. */
  const lost = new Set<string | number>();

  const wayOf = (state: State, moves: string): Way => {
    const { states } = replayRoom({ ...game, start: state }, moves);
    // The last one has won: nothing is left there.
    return new Map(states.map((s, n) => [game.key(s), moves.slice(n)]));
  };

  /** Finds the solution; called ahead of the first press. */
  const prepare = (): Way => {
    if (first) return first;
    const r = search(game, game.start, SOLVE_BUDGET);
    first = r.kind === "found" ? wayOf(game.start, r.moves) : new Map();
    return first;
  };
  const known = (state: State) => {
    const key = game.key(state);
    return prepare().get(key) ?? second.get(key);
  };
  /** What is left to win; `none` when it is certain that nothing is. */
  const ask = (state: State): { left?: string; none?: true } => {
    const left = known(state);
    if (left !== undefined) return { left };
    const key = game.key(state);
    if (lost.has(key)) return { none: true };
    const r = search(game, state, HINT_BUDGET);
    if (r.kind === "none") {
      lost.add(key);
      return { none: true };
    }
    if (r.kind === "unknown") return {};
    second = wayOf(state, r.moves);
    return { left: r.moves };
  };

  /** The number of moves after which the play was lost, or null. */
  const lostAt = (states: readonly State[]): number | null => {
    let [won, end] = [0, states.length - 1];
    if (!ask(states[end] as State).none) return null;
    // Once lost a play stays lost, so the first such step is found by halving.
    while (end - won > 1) {
      const mid = (won + end) >> 1;
      if (ask(states[mid] as State).none) end = mid;
      else won = mid;
    }
    return end;
  };

  const back = (states: readonly State[], moves: string): Hint => {
    const end = lostAt(states);
    if (end && ask(states[end - 1] as State).left !== undefined)
      return { kind: "back", moves: moves.slice(0, end - 1) };
    for (let n = (end ?? states.length) - 1; n > 0; n--)
      if (known(states[n] as State) !== undefined)
        return { kind: "back", moves: moves.slice(0, n) };
    return { kind: "back", moves: "" };
  };

  const next = (moves: string): Hint => {
    const { states } = replayRoom(game, moves);
    let state = states[states.length - 1] as State;
    const { left } = ask(state);
    if (left === undefined) return back(states, moves);
    // No room left under MAX_MOVES: from the start there always is.
    if (moves.length + left.length > MAX_MOVES)
      return { kind: "back", moves: "" };
    let on = moves;
    for (const letter of left) {
      const m = moveOf(game, state, letter);
      if (!m) break;
      on += letter;
      state = m.state;
      if (m.isUse || m.isGoal) break;
    }
    return { kind: "on", moves: on };
  };

  return {
    prepare,
    next,
    /** The part of a play after which nothing wins any more, or null. */
    lostFrom: (moves: string): string | null => {
      const end = lostAt(replayRoom(game, moves).states);
      return end === null ? null : moves.slice(0, end);
    },
  };
}
