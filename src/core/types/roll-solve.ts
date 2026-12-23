import {
  type Board,
  DIRS,
  isSolved,
  parseBoard,
  type State,
  startOf,
  step,
} from "./roll-sim.ts";

// The search for the fewest rolls. It is exact and needs no budget: a cell,
// one of 24 ways to lie and the marks met make at most 36 x 24 x 8 states.

const keyOf = ({ at, die, met }: State) =>
  `${at} ${die.top}${die.north}${die.east} ${met.map(Number).join("")}`;

const same = (a: State, b: State) => keyOf(a) === keyOf(b);

/** The fewest rolls from `state` to every mark met, or to `goal`; or null. */
export function solve(board: Board, state: State, goal?: State): string | null {
  const done = (s: State) => (goal ? same(s, goal) : isSolved(s));
  if (done(state)) return "";
  const seen = new Set([keyOf(state)]);
  let edge: { state: State; moves: string }[] = [{ state, moves: "" }];
  while (edge.length > 0) {
    const next: typeof edge = [];
    for (const from of edge)
      for (const dir of DIRS) {
        const to = step(board, from.state, dir);
        if (!to) continue;
        const moves = from.moves + dir;
        if (done(to)) return moves;
        const key = keyOf(to);
        if (seen.has(key)) continue;
        seen.add(key);
        next.push({ state: to, moves });
      }
    edge = next;
  }
  return null;
}

/** Rolls of an easy level at most: few enough to see to the end. */
const EASY_ROLLS = 4;

/** Whether the level is one short way: one mark, a few rolls. */
export function direct(data: unknown): boolean {
  const board = parseBoard(data);
  if (board?.marks.length !== 1) return false;
  const moves = solve(board, startOf(board));
  return moves !== null && moves.length <= EASY_ROLLS;
}
