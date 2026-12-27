import type { VerifyResult } from "./common.ts";

// The rules of the "gears" type (Gears) without zod, for gears.ts and the
// client view. A motor turns, gears that touch turn opposite ways, and gears
// from the tray go on pegs until every bell turns as its arrow says. A gear
// that is pushed both ways at once jams them all, and a sleeping gear must
// stand still. Units are 1/30 of the board's width.

export const WIDTH = 30;
/** The field's height when a level names none. */
export const HEIGHT = 27;
const MIN_HEIGHT = 12;
/** Whole numbers rarely meet exactly: this much gap or overlap still touches. */
const TOUCH = 0.1;
/** What stays free between a gear and the field's edge. */
const EDGE = 0.5;
const MIN_RADIUS = 2;
export const MAX_RADIUS = 4;
const MAX_BELLS = 2;
const MAX_STILL = 2;
export const MAX_PEGS = 10;
export const MAX_TRAY = 6;
/** Between two pegs, so that each can be told and hit. */
const PEG_GAP = 3;

/** 1: clockwise, -1: counterclockwise. */
export type Way = 1 | -1;
/** x, y, radius. */
export type Gear = [number, number, number];
type Turning = [number, number, number, Way];

export type GearsData = {
  height?: number;
  motor: Turning;
  /** Each with the way it has to turn. */
  bells: Turning[];
  /** The sleeping gears. */
  still: Gear[];
  /** x, y. */
  pegs: [number, number][];
  /** The radii of the gears to place. */
  tray: number[];
};

/** Why a gear can't go on a peg: a gear is on it, the edge, or another gear. */
export type Refusal = "taken" | "wall" | "gear";

export type Run = {
  /** As `gearsOf`: every list below goes by its index. */
  gears: Gear[];
  /** Which way each gear turns; 0: it stands still. */
  ways: (Way | 0)[];
  /** The gear that drives each one; -1 for the motor and what stands still. */
  from: number[];
  /** Pairs that touch and want to turn the same way; any of them jams all. */
  jams: [number, number][];
  isWon: boolean;
};

/** The room between two gears, negative when they overlap. */
export const gap = (a: Gear, b: Gear): number =>
  Math.hypot(a[0] - b[0], a[1] - b[1]) - a[2] - b[2];

export const isTouching = (a: Gear, b: Gear): boolean =>
  Math.abs(gap(a, b)) <= TOUCH;

/** The gears that are there from the start: motor, bells, sleeping gears. */
export const fixedOf = (d: GearsData): Gear[] =>
  [d.motor, ...d.bells, ...d.still].map(([x, y, r]) => [x, y, r]);

/** All gears on the board: the fixed ones, then those on pegs, in peg order. */
export const gearsOf = (d: GearsData, on: readonly number[]): Gear[] => [
  ...fixedOf(d),
  ...d.pegs.flatMap(([x, y], i): Gear[] => (on[i] ? [[x, y, on[i]]] : [])),
];

const isInside = ({ height = HEIGHT }: GearsData, [x, y, r]: Gear): boolean =>
  x - r >= EDGE &&
  x + r <= WIDTH - EDGE &&
  y - r >= EDGE &&
  y + r <= height - EDGE;

/** Why a gear of radius `r` can't go on a peg, or null when it can. */
export function refusal(
  d: GearsData,
  on: readonly number[],
  peg: number,
  r: number,
): Refusal | null {
  if (on[peg]) return "taken";
  const gear: Gear = [...d.pegs[peg], r];
  if (!isInside(d, gear)) return "wall";
  return gearsOf(d, on).some((o) => gap(o, gear) < -TOUCH) ? "gear" : null;
}

/** How everything turns with these radii on the pegs (0: none). */
export function run(d: GearsData, on: readonly number[]): Run {
  const gears = gearsOf(d, on);
  const ways: (Way | 0)[] = gears.map(() => 0);
  const from = gears.map(() => -1);
  ways[0] = d.motor[3];
  // From the motor outwards; the list grows while it is walked.
  const driven = [0];
  for (const i of driven)
    gears.forEach((g, j) => {
      if (ways[j] || !isTouching(g, gears[i])) return;
      ways[j] = ways[i] === 1 ? -1 : 1;
      from[j] = i;
      driven.push(j);
    });

  const jams = driven.flatMap((i) =>
    driven
      .filter(
        (j) => i < j && ways[i] === ways[j] && isTouching(gears[i], gears[j]),
      )
      .map((j): [number, number] => [i, j]),
  );
  const sleepers = 1 + d.bells.length;
  const isWon =
    jams.length === 0 &&
    d.bells.every(([, , , way], i) => ways[1 + i] === way) &&
    d.still.every((_, i) => ways[sleepers + i] === 0);
  return { gears, ways, from, jams, isWon };
}

/** The tray's radii that are not on a peg. */
export function sizesLeft(d: GearsData, on: readonly number[]): number[] {
  const left = [...d.tray];
  for (const r of on) {
    const i = left.indexOf(r);
    if (i >= 0) left.splice(i, 1);
  }
  return left;
}

/** The submission's rules: gears of the tray that all fit, and it is won. */
export function check(d: GearsData, on: readonly number[]): VerifyResult {
  if (on.length !== d.pegs.length) return { ok: false, reason: "wrong-length" };
  const placed = on.map(() => 0);
  for (const [peg, r] of on.entries()) {
    if (!r) continue;
    if (!sizesLeft(d, placed).includes(r))
      return { ok: false, reason: "not-in-tray" };
    const reason = refusal(d, placed, peg, r);
    if (reason) return { ok: false, reason };
    placed[peg] = r;
  }
  return run(d, on).isWon ? { ok: true } : { ok: false, reason: "not-solved" };
}

const isWithin = (n: number, min: number, max: number) => n >= min && n <= max;

/** Why `d` is no playable level, or null when it is. Cheap: no search. */
export function levelProblem(d: GearsData): string | null {
  const { height = HEIGHT, bells, still, pegs, tray } = d;
  if (!isWithin(height, MIN_HEIGHT, HEIGHT)) return "bad-height";
  if (!isWithin(bells.length, 1, MAX_BELLS)) return "bad-bells";
  if (still.length > MAX_STILL) return "too-many-sleeping";
  if (!isWithin(pegs.length, 1, MAX_PEGS)) return "bad-pegs";
  if (!isWithin(tray.length, 1, MAX_TRAY)) return "bad-tray";

  const fixed = fixedOf(d);
  const radii = [...fixed.map(([, , r]) => r), ...tray];
  if (radii.some((r) => !isWithin(r, MIN_RADIUS, MAX_RADIUS)))
    return "bad-radius";
  if (fixed.some((g) => !isInside(d, g))) return "outside";
  // So nothing but the motor turns at the start: no level starts won.
  if (fixed.some((a, i) => fixed.some((b, j) => j < i && gap(a, b) <= TOUCH)))
    return "fixed-gears-touch";

  const points = pegs.map(([x, y]): Gear => [x, y, 0]);
  if (
    points.some((a, i) => points.some((b, j) => j < i && gap(a, b) < PEG_GAP))
  )
    return "pegs-too-close";
  if (points.some((p) => fixed.some((g) => gap(p, g) <= 0)))
    return "peg-under-gear";
  return null;
}
