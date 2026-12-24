import type { Dir } from "../../../core/iso.ts";
import {
  type Board,
  check,
  count,
  fits,
  type Heights,
  heightsOf,
} from "../../../core/types/shadow-sim.ts";
import { fewest, nearest } from "../../../core/types/shadow-solve.ts";
import { target } from "../../board/steps.ts";

// The pure part of the Shadows board: what a press does to a tower, the hint,
// where the walls stand and how the small floor plan turns. No DOM, no i18n.

export const withHeight = (
  heights: Heights,
  cell: number,
  h: number,
): Heights => heights.map((v, i) => (i === cell ? h : v));

/** One more cube on `cell`; a full tower goes back to one cube. */
export function addTo(board: Board, heights: Heights, cell: number): Heights {
  const h = heights[cell] ?? 0;
  if (h === 0) return heights;
  return withHeight(heights, cell, h >= board.top ? 1 : h + 1);
}

/** One cube less, down to the one that has to stay. */
export function takeFrom(heights: Heights, cell: number): Heights {
  const h = heights[cell] ?? 0;
  return h > 1 ? withHeight(heights, cell, h - 1) : heights;
}

export const isSolved = (board: Board, heights: Heights): boolean =>
  fits(board, heights) && count(heights) === fewest(board);

/**
 * One tower and its height in the nearest building with the fewest cubes, the
 * tallest first; null when that building stands already.
 */
export function nextHint(
  board: Board,
  heights: Heights,
): { cell: number; h: number } | null {
  let best: { cell: number; h: number } | null = null;
  nearest(board, heights).forEach((h, cell) => {
    if (h !== heights[cell] && h > (best?.h ?? 0)) best = { cell, h };
  });
  return best;
}

/** A review's building, only when verify accepts it. */
export function reviewHeights(
  board: Board,
  submission: unknown,
): Heights | null {
  if (typeof submission !== "object" || submission === null) return null;
  const { heights } = submission as { heights?: unknown };
  return check(board, fewest(board), heights).ok
    ? heightsOf(board, heights)
    : null;
}

/** The room between the building and each wall, in cells. */
export const GAP = 0.75;

/**
 * A wall and the shadow line it wants: `point` is the place `i` cells along it
 * and `z` steps up, on the board's grid.
 */
export type Wall = {
  of: "front" | "side";
  point: (i: number, z: number) => [x: number, y: number, z: number];
};

/** Seen nearly edge-on a wall is not drawn: there it changes sides. */
const EDGE_ON = 0.01;

/** The two walls behind the building, for a board turned to `angle`. */
export function wallsAt(n: number, angle: number): Wall[] {
  const sin = Math.sin((angle * Math.PI) / 180);
  const cos = Math.cos((angle * Math.PI) / 180);
  const far = n + 2 * GAP;
  const out: Wall[] = [];
  if (Math.abs(sin) > EDGE_ON) {
    const x = sin > 0 ? 0 : far;
    out.push({ of: "side", point: (i, z) => [x, GAP + i, z] });
  }
  if (Math.abs(cos) > EDGE_ON) {
    const y = cos > 0 ? 0 : far;
    out.push({ of: "front", point: (i, z) => [GAP + i, y, z] });
  }
  return out;
}

type Cell = { x: number; y: number };

/** Where a cell is on the floor plan after `quarter` turns of the board. */
export function onPlan(n: number, quarter: number, cell: number): Cell {
  let at = { x: cell % n, y: Math.floor(cell / n) };
  for (let q = ((quarter % 4) + 4) % 4; q > 0; q--)
    at = { x: n - 1 - at.y, y: at.x };
  return at;
}

/** The cell at a place on the floor plan. */
export function fromPlan(n: number, quarter: number, { x, y }: Cell): number {
  // Turning on through the rest of a full turn undoes it.
  const at = onPlan(n, 4 - (((quarter % 4) + 4) % 4), y * n + x);
  return at.y * n + at.x;
}

/** The cell next to `cell`, or `cell` itself at the edge. */
export function stepFrom(n: number, cell: number, dir: Dir): number {
  const to = target(n, n, cell, dir);
  return to < 0 ? cell : to;
}
