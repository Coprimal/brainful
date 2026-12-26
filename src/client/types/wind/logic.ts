import { DIRS } from "../../../core/room.ts";
import {
  type Cliff,
  glideOf,
  heightOf,
  isFan,
} from "../../../core/types/wind-sim.ts";
import type { Spot } from "../../board/isoTurn.ts";
import { DELTA, type Dir, target } from "../../board/steps.ts";

// The pure part of the Glide board. No DOM, no i18n. A `cliff` here is the room
// as it is before the move: `nowOf` says which fans blow.

/** The way the walker looks: that of its last step. */
export const facingOf = (moves: string): Dir => (moves.slice(-1) || "D") as Dir;

/** The glides from a cell, each with its way. */
export const glidesOf = (cliff: Cliff, at: number) =>
  DIRS.flatMap((dir) => {
    const way = glideOf(cliff, at, dir);
    return way ? [{ dir, way }] : [];
  });

/**
 * The move of a tapped cell: a glide that goes over it or ends there. Undefined:
 * no glide does, the tap is a step to a neighbor or nothing.
 */
export const letterOn = (
  cliff: Cliff,
  at: number,
  cell: number,
): Dir | undefined =>
  glidesOf(cliff, at).find(({ way }) => way.some((s) => s.cell === cell))?.dir;

/**
 * The stops of a move that is more than a step, from `from` to where the walker
 * comes to rest: a glide, or a step onto a fan that lifts it. Else null.
 */
export function stopsOf(cliff: Cliff, from: number, dir: Dir): Spot[] | null {
  const on = (cell: number, z: number): Spot => ({
    x: cell % cliff.w,
    y: Math.floor(cell / cliff.w),
    z,
  });
  const start = on(from, heightOf(cliff, from));
  const way = glideOf(cliff, from, dir);
  if (way) return [start, ...way.map(({ cell, z }) => on(cell, z))];
  const to = target(cliff.w, cliff.h, from, dir);
  if (to < 0 || !isFan(cliff, to)) return null;
  // Over the higher of the two floors, and up.
  const z = Math.max(start.z, cliff.ground[to] ?? 0);
  const [dx, dy] = DELTA[dir];
  const over = { x: start.x + dx, y: start.y + dy, z };
  const up = on(to, heightOf(cliff, to));
  return z === start.z ? [start, over, up] : [start, { ...start, z }, over, up];
}

/** The same as the `via` of a piece: seen from the last stop, without it. */
export const viaOf = (stops: readonly Spot[]): Spot[] => {
  const end = stops[stops.length - 1] as Spot;
  return stops
    .slice(0, -1)
    .map(({ x, y, z }) => ({ x: x - end.x, y: y - end.y, z: z - end.z }));
};
