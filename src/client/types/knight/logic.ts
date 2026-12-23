import {
  type Board,
  boardOf,
  check,
  type KnightData,
  type Walk,
  waysOn,
} from "../../../core/types/knight-sim.ts";
import { finish } from "../../../core/types/knight-solve.ts";

// The pure part of the knight board: a jump, the square the keys pick, when
// the walk has no way on, and the hint. No DOM, no i18n.

export type { Board, KnightData, Walk };
export { boardOf, waysOn };

/** Where square i is, in cell units. */
export const spot = (b: Board, i: number) => ({
  x: i % b.w,
  y: Math.floor(i / b.w),
});

/** The square at (x, y), or -1 where there is none. */
export function squareAt(b: Board, x: number, y: number): number {
  if (x < 0 || y < 0 || x >= b.w || y >= b.h) return -1;
  const i = y * b.w + x;
  return b.open[i] ? i : -1;
}

/** The holes with squares all round, which would look like one more square;
 * a hole that is open to the edge is just the board's shape. */
export function innerHoles(b: Board): number[] {
  const inside = new Set(b.open.flatMap((open, i) => (open ? [] : i)));
  const outside = (x: number, y: number) =>
    x < 0 ||
    y < 0 ||
    x >= b.w ||
    y >= b.h ||
    !(b.open[y * b.w + x] || inside.has(y * b.w + x));
  // Each round takes away the holes beside the outside, until none is.
  for (let found = true; found; ) {
    found = false;
    for (const i of inside) {
      const { x, y } = spot(b, i);
      if (
        outside(x - 1, y) ||
        outside(x + 1, y) ||
        outside(x, y - 1) ||
        outside(x, y + 1)
      )
        found = inside.delete(i);
    }
  }
  return [...inside];
}

/** The walk with a jump to `to`; the same walk when the knight can't. */
export const jump = (b: Board, walk: Walk, to: number): Walk =>
  waysOn(b, walk).includes(to) ? [...walk, to] : walk;

const TURN: Record<string, 1 | -1> = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
};
export const isArrow = (key: string) => Object.hasOwn(TURN, key);

/** The marked square an arrow goes to from `picked` (-1: none yet), round the
 * knight clockwise or back; -1 when none is marked. */
export function turn(ways: readonly number[], picked: number, key: string) {
  const by = TURN[key] ?? 0;
  const at = ways.indexOf(picked);
  if (at < 0) return ways[by < 0 ? ways.length - 1 : 0] ?? -1;
  return ways[(at + by + ways.length) % ways.length] ?? -1;
}

export const isSolved = (b: Board, walk: Walk) => check(b, walk).ok;

/** No jump left, yet some squares are. */
export const isStuck = (b: Board, walk: Walk): boolean =>
  walk.length < b.size && waysOn(b, walk).length === 0;

/** The submission: the squares as [x, y]. */
export const pairsOf = (b: Board, walk: Walk): [number, number][] =>
  walk.map((i) => [i % b.w, Math.floor(i / b.w)]);

/** A review's walk, only when verify accepts it; else just the start. */
export function reviewWalk(b: Board, submission: unknown): Walk {
  const pairs = (submission as { walk?: unknown } | null)?.walk;
  if (!Array.isArray(pairs)) return [b.start];
  const walk = pairs.map((p) =>
    Array.isArray(p) && p.every(Number.isInteger)
      ? squareAt(b, p[0], p[1])
      : -1,
  );
  return isSolved(b, walk) ? walk : [b.start];
}

/**
 * The walk after a hint: one more jump of a full tour, or, when none can come
 * of this walk, back to the last place that had one (`back`). A place the
 * search can't settle within its budget counts as lost: the hint then goes
 * back further than it had to, never on along a wrong way.
 */
export function nextHint(
  b: Board,
  walk: Walk,
): { walk: Walk; kind: "jump" | "back" } {
  for (let n = walk.length; n > 0; n--) {
    const tour = finish(b, walk.slice(0, n));
    if (!Array.isArray(tour)) continue;
    return n < walk.length
      ? { walk: walk.slice(0, n), kind: "back" }
      : { walk: tour.slice(0, n + 1), kind: "jump" };
  }
  return { walk, kind: "jump" };
}
