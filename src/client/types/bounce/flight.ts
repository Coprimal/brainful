import type { Hop, Springs, Yard } from "../../../core/types/bounce-sim.ts";
import { DELTA } from "../../board/steps.ts";

// How the ball flies: the way of a run as leaps through the air, each as high
// as the rules say, and where the ball is at a moment of one. Pure.

export type Vec = readonly [x: number, y: number, z: number];

/** Half of the ball's width, in cells. */
export const R = 0.22;
/** How high the ball lies on a spring and in the basket, in steps. */
export const ON_SPRING = 0.64;
const IN_BASKET = 0.55;
/** It clears the highest floor it can get to by this much. */
const CLEAR = 0.6;
/** Over the edge it falls out of sight, to here. */
const GONE = -2.6;
/** The time to fall one step is this, and grows with the root of the height (ms). */
const FALL_MS = 105;

export type Leap = {
  a: Vec;
  b: Vec;
  /** The highest point, and the share of the time when it is there. */
  apex: number;
  up: number;
  ms: number;
  /** It meets a floor half way and drops back. */
  isWall: boolean;
  /** How the way across is spread over the time: see `along`. */
  bend: number;
};

/** Where the ball lies on `cell`. */
export function restOn(yard: Yard, springs: Springs, cell: number): Vec {
  const lift =
    cell === yard.start || springs.has(cell)
      ? ON_SPRING
      : cell === yard.flag
        ? IN_BASKET
        : 0;
  return [
    (cell % yard.w) + 0.5,
    Math.floor(cell / yard.w) + 0.5,
    (yard.ground[cell] ?? 0) + lift,
  ];
}

/** The part of the way across at which the ball reaches the next cell. */
const EDGE = 0.5 - R;

export function leapOf(yard: Yard, springs: Springs, hop: Hop): Leap {
  const a = restOn(yard, springs, hop.from);
  const [dx, dy] = DELTA[hop.dir];
  const b: Vec =
    hop.to < 0
      ? [a[0] + dx, a[1] + dy, GONE]
      : hop.to === hop.from
        ? [a[0] + dx * EDGE, a[1] + dy * EDGE, a[2]]
        : restOn(yard, springs, hop.to);
  const apex = Math.max(hop.peak + CLEAR, b[2] + 0.3);
  const [rise, fall] = [Math.sqrt(apex - a[2]), Math.sqrt(apex - b[2])];
  // It may cross into the next cell only while it is above that floor, and
  // leave its own only above this one.
  const [low, high] = a[2] < b[2] ? [rise, fall] : [fall, rise];
  const isOver = Math.max(0.05, (low - high) / (low + high));
  const bend = isOver > EDGE ? Math.log(EDGE) / Math.log(isOver) : 1;
  return {
    a,
    b,
    apex,
    up: rise / (rise + fall),
    ms: (rise + fall) * FALL_MS,
    isWall: hop.to === hop.from,
    bend,
  };
}

/** How far across the ball is, 0 to 1, after the share `t` of the time. */
function along({ a, b, bend, isWall }: Leap, t: number): number {
  if (isWall) return t < 0.5 ? 2 * t : 2 - 2 * t;
  return a[2] < b[2] ? t ** bend : 1 - (1 - t) ** bend;
}

export function pointAt(leap: Leap, t: number): Vec {
  const { a, b, apex, up } = leap;
  const s = along(leap, t);
  const [from, share] =
    t < up ? [a[2], (up - t) / up] : [b[2], (t - up) / (1 - up)];
  return [
    a[0] + (b[0] - a[0]) * s,
    a[1] + (b[1] - a[1]) * s,
    apex - (apex - from) * share ** 2,
  ];
}

/** Where the ball is `ms` after it was let go: in which leap, how far through it. */
export function momentOf(
  leaps: readonly Leap[],
  ms: number,
): { i: number; t: number; isOver: boolean } {
  let left = ms;
  for (const [i, leap] of leaps.entries()) {
    if (left < leap.ms) return { i, t: left / leap.ms, isOver: false };
    left -= leap.ms;
  }
  return { i: leaps.length - 1, t: 1, isOver: true };
}

export const lengthOf = (leaps: readonly Leap[]) =>
  leaps.reduce((sum, { ms }) => sum + ms, 0);
