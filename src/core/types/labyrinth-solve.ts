import { type Board, boardOf, DIRS, nearOf, stepTo } from "./labyrinth-sim.ts";

// The one way through a classic maze and what makes it hard: how deep the
// wrong ways go. No search with a budget: there is one way to each cell.

/** Per cell the cell before it on the way from the entrance; -1 there. */
export function cameFrom(b: Board): number[] {
  const from = b.right.map(() => -1);
  const order = [b.in.cell];
  for (const i of order)
    for (const to of nearOf(b, i))
      if (to !== from[i]) {
        from[to] = i;
        order.push(to);
      }
  return from;
}

/** The cells from the entrance to cell `i`, both included. */
export function wayTo(from: readonly number[], i: number): number[] {
  const way: number[] = [];
  for (let at = i; at >= 0; at = from[at] ?? -1) way.push(at);
  return way.reverse();
}

/** The steps along cells that lie side by side. */
export const movesOf = (b: Board, way: readonly number[]): string =>
  way
    .slice(1)
    .map((to, k) => DIRS.find((dir) => stepTo(b, way[k] as number, dir) === to))
    .join("");

/** The way through: its steps. */
export const wayOut = (b: Board): string =>
  movesOf(b, wayTo(cameFrom(b), b.out.cell));

/**
 * The wrong ways off the way through, in its order: how many cells into each
 * one its farthest dead end lies. Those past the exit don't count: the maze is
 * solved there.
 */
export function wrongWays(b: Board): number[] {
  const from = cameFrom(b);
  const way = wayTo(from, b.out.cell);
  const on = new Set(way);
  const depth = (i: number): number =>
    1 +
    Math.max(
      0,
      ...nearOf(b, i)
        .filter((to) => to !== from[i])
        .map(depth),
    );
  return way
    .slice(0, -1)
    .flatMap((i) => nearOf(b, i).filter((to) => !on.has(to)))
    .map(depth);
}

/** Each dead end is seen at a glance: no wrong way goes deeper than this. */
const GLANCE = 3;

/** Whether no wrong way has to be followed to see that it is one. */
export function direct(data: unknown): boolean {
  const b = boardOf(data);
  return b !== null && wrongWays(b).every((deep) => deep <= GLANCE);
}
