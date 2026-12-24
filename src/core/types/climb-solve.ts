import { type Board, DIRS, isSolved, type State, step } from "./climb-sim.ts";

// The search of a Step Up level: breadth-first over single moves, so it finds
// the fewest moves. Bounded by the positions it stores.

/** Most positions for a level's solution (admin mode and the checks). */
export const SOLVE_BUDGET = 60_000;
/** Most positions while the player waits: a hint, a dead end. */
export const HINT_BUDGET = 10_000;

export type Solved =
  { kind: "found"; moves: string } | { kind: "none" } | { kind: "unknown" };

/** Equal for two states exactly when what can happen next is the same. */
export function positionKey(board: Board, state: State): number {
  const cells = board.w * board.h;
  return state.crates
    .map((c) => c.cell)
    .sort((a, b) => a - b)
    .reduce((n, c) => n * cells + c, state.at);
}

/** A cap on the way itself; with it `none` means: no such way. */
export type Within = { moves: number; pushes: number };

/**
 * A shortest way to the flag from `state`; `none` when there is none for
 * certain, `unknown` when more than `budget` positions would be stored.
 */
export function solve(
  board: Board,
  state: State,
  budget: number,
  within?: Within,
): Solved {
  if (isSolved(board, state)) return { kind: "found", moves: "" };
  type Node = { state: State; pushes: number; from: Node | null; dir: string };
  // With a cap on pushes a position reached with fewer of them is another one.
  const key = (n: Node) =>
    positionKey(board, n.state) * (within ? within.pushes + 1 : 1) +
    (within ? n.pushes : 0);
  const spell = (n: Node) => {
    let moves = "";
    for (let m: Node | null = n; m; m = m.from) moves = m.dir + moves;
    return moves;
  };
  let ring: Node[] = [{ state, pushes: 0, from: null, dir: "" }];
  const seen = new Set(ring.map(key));
  for (let n = 0; ring.length > 0 && n < (within?.moves ?? Infinity); n++) {
    const next: Node[] = [];
    for (const from of ring) {
      for (const dir of DIRS) {
        const r = step(board, from.state, dir);
        if ("reason" in r) continue;
        const pushes = from.pushes + (r.kind === "push" ? 1 : 0);
        if (within && pushes > within.pushes) continue;
        const node = { state: r.state, pushes, from, dir };
        if (isSolved(board, r.state)) {
          return { kind: "found", moves: spell(node) };
        }
        const k = key(node);
        if (seen.has(k)) continue;
        if (seen.size >= budget) return { kind: "unknown" };
        seen.add(k);
        next.push(node);
      }
    }
    ring = next;
  }
  return { kind: "none" };
}
