import {
  type Board,
  DIRS,
  type Dir,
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
const keyMet = ({ met }: State) => met.map(Number).join("");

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

/** Rolls to each mark of an easy level at most: few enough to see both ways
 * there at a glance. */
const EASY_ROLLS = 2;
const EASY_MARKS = 2;

/** Whether every mark is a roll or two from the one before it. */
export function direct(data: unknown): boolean {
  const board = parseBoard(data);
  if (!board || board.marks.length > EASY_MARKS) return false;
  let state: State | null = startOf(board);
  let since = 0;
  for (const c of solve(board, state) ?? "") {
    const next: State | null = step(board, state, c as Dir);
    if (!next || ++since > EASY_ROLLS) return false;
    if (keyMet(next) !== keyMet(state)) since = 0;
    state = next;
  }
  return isSolved(state);
}
