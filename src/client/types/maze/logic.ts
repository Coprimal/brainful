import {
  check,
  DIRS,
  type Dir,
  KEYS,
  MAX_MOVES,
  type Maze,
  replay,
  type State,
  startOf,
  stateKey,
  step,
} from "../../../core/types/maze-sim.ts";

// The pure part of the maze board. The move string (U, D, L, R, every step
// in the order walked) is the one source of truth: the walker's state is its
// replay (core `replay`, so the view and verify agree), undo pops it and the
// submission is the string itself. The path on the board is the walk with
// its loops erased, so a trip to fetch a key and back draws no doubled
// line. Also the hint (one step of a shortest way to the exit), what stands on
// a gate and where a play is lost. How a key press or a gesture becomes a step
// is in board/steps.ts. No DOM, no i18n.

export type { Dir, Maze, State };

/** A board cell as [x, y]. */
export type Cell = [number, number];

/** The walker's state after `moves`; the start when they are no walk. */
export function stateOf(maze: Maze, moves: string): State {
  const r = replay(maze, moves);
  return "state" in r ? r.state : startOf(maze);
}

/** What one step from `moves` does: the longer walk, or why it can't. */
export type Stepped =
  | { moves: string; state: State }
  | {
      reason:
        | "off-map"
        | "wall"
        | "door-locked"
        | "gate-shut"
        | "too-many-moves";
    };

/**
 * One step `dir` from the walk `moves` (whose state is `state`): the walk
 * with it added, or the core's reason (a wall, the map's edge, a locked
 * door, a shut gate) and `too-many-moves` once the walk is as long as verify
 * allows.
 */
export function walk(
  maze: Maze,
  moves: string,
  state: State,
  dir: Dir,
): Stepped {
  if (moves.length >= MAX_MOVES) return { reason: "too-many-moves" };
  const r = step(maze, state, dir);
  return "state" in r ? { moves: moves + dir, state: r.state } : r;
}

const cellOf = (maze: Maze, i: number): Cell => [
  i % maze.w,
  Math.floor(i / maze.w),
];

/**
 * The path drawn on the board: the walk from the start with its loops
 * erased (stepping onto a cell already on the path cuts it back to that
 * cell). Stops at the first move that is not a legal step.
 */
export function displayPath(maze: Maze, moves: string): Cell[] {
  const path = [maze.start];
  const at = new Map([[maze.start, 0]]);
  let state = startOf(maze);
  for (const c of moves) {
    const r = step(maze, state, c as Dir);
    if (!("state" in r)) break;
    state = r.state;
    const i = at.get(state.at);
    if (i !== undefined) {
      for (const gone of path.splice(i + 1)) at.delete(gone);
    } else {
      at.set(state.at, path.length);
      path.push(state.at);
    }
  }
  return path.map((i) => cellOf(maze, i));
}

/** Every cell of the walk, detours included, as SVG polyline points. */
export function walkPoints(maze: Maze, moves: string): string {
  let state = startOf(maze);
  const cells = [state.at];
  for (const c of moves) {
    const r = step(maze, state, c as Dir);
    if (!("state" in r)) break;
    state = r.state;
    cells.push(state.at);
  }
  return cells
    .map((i) => cellOf(maze, i))
    .map(([x, y]) => `${x + 0.5},${y + 0.5}`)
    .join(" ");
}

/**
 * The hint: the first step of a shortest walk from `state` to the exit, a
 * breadth-first search over the states as the core's `shortestWalk`. Null on
 * the exit, or with no way out, which only a clock can bring about.
 */
export function nextStep(maze: Maze, state: State): Dir | null {
  if (state.at === maze.exit) return null;
  const seen = new Uint8Array(
    maze.w * maze.h * (1 << KEYS.length) * (maze.last + 1),
  );
  seen[stateKey(maze, state)] = 1;
  // Each state remembers the first step that led to it.
  let ring: { s: State; first: Dir }[] = [];
  for (const dir of DIRS) {
    const r = step(maze, state, dir);
    if (!("state" in r)) continue;
    const k = stateKey(maze, r.state);
    if (seen[k]) continue;
    seen[k] = 1;
    ring.push({ s: r.state, first: dir });
  }
  while (ring.length > 0) {
    const next: typeof ring = [];
    for (const { s, first } of ring) {
      if (s.at === maze.exit) return first;
      for (const dir of DIRS) {
        const r = step(maze, s, dir);
        if (!("state" in r)) continue;
        const k = stateKey(maze, r.state);
        if (seen[k]) continue;
        seen[k] = 1;
        next.push({ s: r.state, first });
      }
    }
    ring = next;
  }
  return null;
}

/**
 * The first part of `moves` from which there is no way out any more, or null
 * when there still is one.
 */
export function lostFrom(maze: Maze, moves: string): string | null {
  const isLost = (n: number) => {
    const state = stateOf(maze, moves.slice(0, n));
    return state.at !== maze.exit && nextStep(maze, state) === null;
  };
  let [free, end] = [0, moves.length];
  if (!isLost(end)) return null;
  // Once lost a play stays lost, so the first such step is found by halving.
  while (end - free > 1) {
    const mid = (free + end) >> 1;
    if (isLost(mid)) end = mid;
    else free = mid;
  }
  return moves.slice(0, end);
}

/**
 * What a hint does after `moves`: a step on, or with no way out from there
 * back to the last position that has one. Null on the exit.
 */
export function nextHint(
  maze: Maze,
  moves: string,
): { dir: Dir } | { back: string } | null {
  const dir = nextStep(maze, stateOf(maze, moves));
  if (dir) return { dir };
  const lost = lostFrom(maze, moves);
  return lost === null ? null : { back: lost.slice(0, -1) };
}

/** Whether the level has a clock. */
export const hasClock = (maze: Maze): boolean =>
  [maze.until, maze.from, maze.set].some((cells) => cells.some((n) => n >= 0));

/** A gate as it is while the clock shows one number. */
export type Gate = {
  /** What the clock shows while the gate is open: "0–4", or "6+". */
  label: string;
  isOpen: boolean;
  /** Steps until it shuts or opens, null when no step changes it any more. */
  left: number | null;
};

/**
 * The gate of the core's numbers, for who looks at the clock. The core counts
 * the step that enters, which is one more than the clock shows before it: a
 * gate `until` n is open while the clock shows less than n, a gate `from` n
 * once it shows n - 1. Null when neither number is there (-1).
 */
export function gateOf(
  { until, from }: { until: number; from: number },
  clock: number,
): Gate | null {
  if (until > 0) {
    const isOpen = clock < until;
    return {
      label: until > 1 ? `0–${until - 1}` : "0",
      isOpen,
      left: isOpen ? until - clock : null,
    };
  }
  if (from > 0) {
    const isOpen = clock >= from - 1;
    return {
      label: `${from - 1}+`,
      isOpen,
      left: isOpen ? null : from - 1 - clock,
    };
  }
  return null;
}

/** The gate on cell `i`, or null. */
export const gateAt = (maze: Maze, i: number, clock: number): Gate | null =>
  gateOf({ until: maze.until[i] ?? -1, from: maze.from[i] ?? -1 }, clock);

/** A review's moves, only when verify accepts them; else no moves. */
export function reviewMoves(maze: Maze, submission: unknown): string {
  if (typeof submission !== "object" || submission === null) return "";
  const moves = (submission as { moves?: unknown }).moves;
  if (typeof moves !== "string") return "";
  return check(maze, moves).ok ? moves : "";
}
