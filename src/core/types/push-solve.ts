import type { Board, State } from "./push-sim.ts";
import {
  beside,
  DIRS,
  isSolved,
  MAX_MOVES,
  startOf,
  step,
} from "./push-sim.ts";

// The search of a crate-pushing level: breadth-first over pushes, so it
// finds the fewest pushes. Where the player stands matters only through the
// area they can walk to, so a position is the set of crate cells plus that
// area, named by its smallest cell.
//
// Bounded by `budget` positions stored. One prune, and it is exact: a cell
// from which a lone crate can't be pushed to any spot is dead, and a crate
// on it can never be home, whatever the other crates do. So "none" always
// means the whole space was searched.

/** Most positions for a level's solution (admin mode and the checks). */
export const SOLVE_BUDGET = 20_000;
/** Most positions for a hint, which runs while the player waits. */
export const HINT_BUDGET = 5_000;

export type Solved =
  { kind: "found"; moves: string } | { kind: "none" } | { kind: "unknown" };

/** The index in DIRS of each direction's opposite. */
const BACK = [1, 0, 3, 2];

/** `next[i * 4 + d]`: the cell beside i in direction DIRS[d], or -1. */
function neighbours(board: Board): Int16Array {
  const next = new Int16Array(board.w * board.h * 4);
  for (let i = 0; i < next.length; i++) {
    next[i] = beside(board, i >> 2, DIRS[i & 3]);
  }
  return next;
}

/**
 * Marks in `area` the cells the player can walk to from `at` without a push
 * (`taken` = the crates' cells) and returns the smallest one.
 */
function flood(
  next: Int16Array,
  taken: Uint8Array,
  at: number,
  area: Uint8Array,
): number {
  area.fill(0);
  area[at] = 1;
  let least = at;
  const stack = [at];
  for (let i = stack.pop(); i !== undefined; i = stack.pop()) {
    if (i < least) least = i;
    for (let d = 0; d < 4; d++) {
      const to = next[i * 4 + d];
      if (to < 0 || taken[to] || area[to]) continue;
      area[to] = 1;
      stack.push(to);
    }
  }
  return least;
}

/**
 * A position as one number: the sorted crate cells, then the area's smallest
 * cell, as digits in base `cells`. Exact: at most 5 digits in base 100.
 */
function pack(cells: number, crates: number[], least: number): number {
  let n = 0;
  for (const c of crates.slice().sort((a, b) => a - b)) n = n * cells + c;
  return n * cells + least;
}

/**
 * The position of `state`: two states of one board have the same key exactly
 * when their crates stand on the same cells (whichever crate is where) and
 * the player can walk from one to the other.
 */
export function positionKey(board: Board, state: State): string {
  const cells = board.w * board.h;
  const taken = new Uint8Array(cells);
  for (const c of state.crates) taken[c] = 1;
  const area = new Uint8Array(cells);
  const least = flood(neighbours(board), taken, state.at, area);
  return String(pack(cells, state.crates, least));
}

/** The cells a lone crate can be pushed to a spot from (see above). */
function liveCells(board: Board, next: Int16Array): Uint8Array {
  const live = new Uint8Array(board.w * board.h);
  const stack: number[] = [];
  board.spots.forEach((spot, i) => {
    if (!spot) return;
    live[i] = 1;
    stack.push(i);
  });
  for (let i = stack.pop(); i !== undefined; i = stack.pop()) {
    for (let d = 0; d < 4; d++) {
      // Pulled back one cell, with floor behind it for the player.
      const from = next[i * 4 + d];
      if (from < 0 || live[from] || next[from * 4 + d] < 0) continue;
      live[from] = 1;
      stack.push(from);
    }
  }
  return live;
}

/** The crates that can never be pushed onto a spot again, by cell. */
export function stuckCrates(board: Board, state: State): number[] {
  const live = liveCells(board, neighbours(board));
  return state.crates.filter((c) => !live[c]);
}

/** A shortest walk without a push from `state.at` to `goal`, or null. */
export function walkTo(
  board: Board,
  state: State,
  goal: number,
): string | null {
  const seen = new Set([state.at]);
  let ring = [{ at: state.at, moves: "" }];
  while (ring.length > 0) {
    const next: typeof ring = [];
    for (const { at, moves } of ring) {
      if (at === goal) return moves;
      for (const dir of DIRS) {
        const to = beside(board, at, dir);
        if (to < 0 || seen.has(to) || state.crates.includes(to)) continue;
        seen.add(to);
        next.push({ at: to, moves: moves + dir });
      }
    }
    ring = next;
  }
  return null;
}

/**
 * The moves of a list of pushes (each `cell * 4 + d`: the crate on `cell`
 * goes DIRS[d]) from `state`, with a shortest walk before each push.
 */
function spell(board: Board, state: State, pushes: number[]): string | null {
  let s = state;
  let moves = "";
  for (const p of pushes) {
    const dir = DIRS[p & 3];
    const behind = beside(board, p >> 2, DIRS[BACK[p & 3]]);
    const way = walkTo(board, s, behind);
    if (way === null) return null;
    const r = step(board, { at: behind, crates: s.crates }, dir);
    if ("reason" in r) return null;
    s = r.state;
    moves += way + dir;
  }
  return moves;
}

/**
 * The moves that solve the level from `state` with the fewest pushes
 * (`found`, empty when it is solved already), `none` when no moves can, or
 * `unknown` when more than `budget` positions would have to be stored or the
 * moves found are more than MAX_MOVES.
 */
export function solve(board: Board, state: State, budget: number): Solved {
  if (isSolved(board, state)) return { kind: "found", moves: "" };
  const next = neighbours(board);
  const live = liveCells(board, next);
  if (state.crates.some((c) => !live[c])) return { kind: "none" };

  const cells = board.w * board.h;
  const size = state.crates.length;
  const taken = new Uint8Array(cells);
  const area = new Uint8Array(cells);
  const after = new Uint8Array(cells);

  // Position p: its crates are `crates[p * size]` on, the player is at
  // `at[p]`, and it came from `parent[p]` by `push[p]` (`cell * 4 + d`).
  const crates = state.crates.slice();
  const at = [state.at];
  const parent = [-1];
  const push = [-1];
  for (const c of crates) taken[c] = 1;
  const seen = new Set([
    pack(cells, crates, flood(next, taken, state.at, area)),
  ]);
  for (const c of crates) taken[c] = 0;

  const found = (p: number, last: number): Solved => {
    const pushes = [last];
    for (let q = p; parent[q] >= 0; q = parent[q]) pushes.push(push[q]);
    const moves = spell(board, state, pushes.reverse());
    return moves === null || moves.length > MAX_MOVES
      ? { kind: "unknown" }
      : { kind: "found", moves };
  };

  for (let p = 0; p < at.length; p++) {
    const here = crates.slice(p * size, (p + 1) * size);
    for (const c of here) taken[c] = 1;
    flood(next, taken, at[p], area);
    for (let k = 0; k < size; k++) {
      const cell = here[k];
      for (let d = 0; d < 4; d++) {
        const to = next[cell * 4 + d];
        const behind = next[cell * 4 + BACK[d]];
        if (to < 0 || behind < 0) continue;
        if (!live[to] || taken[to] || !area[behind]) continue;
        here[k] = to;
        taken[cell] = 0;
        taken[to] = 1;
        const key = pack(cells, here, flood(next, taken, cell, after));
        if (!seen.has(key)) {
          if (here.every((c) => board.spots[c])) return found(p, cell * 4 + d);
          if (at.length >= budget) return { kind: "unknown" };
          seen.add(key);
          crates.push(...here);
          at.push(cell);
          parent.push(p);
          push.push(cell * 4 + d);
        }
        here[k] = cell;
        taken[to] = 0;
        taken[cell] = 1;
      }
    }
    for (const c of here) taken[c] = 0;
  }
  return { kind: "none" };
}

/**
 * How many positions can be reached from the start, not beyond a solved one
 * and without those `solve` knows to be lost at once; null when there are more
 * than `budget`. Within it `solve` always has an answer, from any of them.
 */
export function positionsOf(board: Board, budget = HINT_BUDGET): number | null {
  const next = neighbours(board);
  const live = liveCells(board, next);
  const states = [startOf(board)];
  const seen = new Set([positionKey(board, states[0])]);
  // The loop also walks what it adds.
  for (const state of states) {
    if (isSolved(board, state)) continue;
    for (const to of pushesFrom(board, next, state)) {
      if (!to.crates.every((c) => live[c])) continue;
      const key = positionKey(board, to);
      if (seen.has(key)) continue;
      if (states.length >= budget) return null;
      seen.add(key);
      states.push(to);
    }
  }
  return states.length;
}

/** The states right after each push that can be made from `state`. */
function pushesFrom(board: Board, next: Int16Array, state: State): State[] {
  const cells = board.w * board.h;
  const taken = new Uint8Array(cells);
  for (const c of state.crates) taken[c] = 1;
  const area = new Uint8Array(cells);
  flood(next, taken, state.at, area);
  return state.crates.flatMap((cell, k) =>
    BACK.flatMap((back, d) => {
      const to = next[cell * 4 + d];
      const behind = next[cell * 4 + back];
      if (to < 0 || behind < 0 || taken[to] || !area[behind]) return [];
      const crates = state.crates.slice();
      crates[k] = to;
      return [{ at: cell, crates }];
    }),
  );
}

/** The steps from the crates to the spots in the best pairing, added up. */
export function stepsHome(board: Board, crates: readonly number[]): number {
  const spots = board.spots.flatMap((spot, i) => (spot ? [i] : []));
  const best = ([crate, ...rest]: readonly number[], left: number[]): number =>
    crate === undefined
      ? 0
      : Math.min(
          ...left.map(
            (spot) =>
              Math.abs((crate % board.w) - (spot % board.w)) +
              Math.abs(
                Math.floor(crate / board.w) - Math.floor(spot / board.w),
              ) +
              best(
                rest,
                left.filter((other) => other !== spot),
              ),
          ),
        );
  return best(crates, spots);
}

/**
 * Whether one who only makes pushes that bring the crates nearer to the spots
 * always gets them home, whichever of these pushes is made.
 */
export function goesStraightHome(board: Board): boolean {
  const next = neighbours(board);
  const known = new Map<string, boolean>();
  const goes = (state: State): boolean => {
    const steps = stepsHome(board, state.crates);
    if (steps === 0) return true;
    const key = positionKey(board, state);
    const old = known.get(key);
    if (old !== undefined) return old;
    const nearer = pushesFrom(board, next, state).filter(
      ({ crates }) => stepsHome(board, crates) < steps,
    );
    const answer = nearer.length > 0 && nearer.every(goes);
    known.set(key, answer);
    return answer;
  };
  return goes(startOf(board));
}
