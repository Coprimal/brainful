import {
  fixedOf,
  type GearsData,
  HEIGHT,
  isTouching,
  type Run,
  WIDTH as UNITS,
} from "../../../core/types/gears-sim.ts";

// Where all stands on the "gears" board, in its own units (360 wide): the
// field, the tray under it, the shape of a gear, and how far each one has
// turned. Angles are in radians, clockwise. No DOM.

export const WIDTH = 360;
/** One unit of the rules. */
export const UNIT = WIDTH / UNITS;
/** The tray's height. */
const TRAY = 92;
/** What the tray leaves free at its sides, and least between two gears. */
const SIDE = 4;
const GAP = 13;

export type Place = readonly [x: number, y: number];
export type Places = {
  /** Where the field ends and the tray begins. */
  floor: number;
  /** Of field and tray. */
  height: number;
  /** Motor, bells, sleeping gears. */
  fixed: Place[];
  pegs: Place[];
  /** Where each gear of the tray waits. */
  tray: Place[];
  /** How large the gears are drawn there: 1 or less. */
  small: number;
};

export function placesOf(d: GearsData): Places {
  const floor = (d.height ?? HEIGHT) * UNIT;
  const spotOf = ([x, y]: readonly number[]): Place => [x * UNIT, y * UNIT];

  const gaps = d.tray.length + 1;
  const room = WIDTH - 2 * SIDE;
  const wide = d.tray.reduce((sum, r) => sum + 2 * r * UNIT, 0);
  const small = Math.min(1, (room - GAP * gaps) / wide);
  const free = (room - wide * small) / gaps;
  let x = SIDE;
  const tray = d.tray.map((r): Place => {
    const half = r * UNIT * small;
    const middle = x + free + half;
    x = middle + half;
    return [middle, floor + TRAY / 2];
  });
  return {
    ...{ floor, height: floor + TRAY, tray, small },
    fixed: fixedOf(d).map(spotOf),
    pegs: d.pegs.map(spotOf),
  };
}

// ---- Teeth. ----

const FULL = 2 * Math.PI;
/** Of one pitch in every size, so that all gears mesh. */
const teethOf = (r: number) => 4 * r;
/** One tooth: how far along the pitch, and how far out from the radius. */
const TOOTH = [
  [-0.29, -3.4],
  [-0.15, 2.7],
  [0.15, 2.7],
  [0.29, -3.4],
] as const;

/** A gear's outline round 0,0 as a path; unturned, a tooth points right. */
export function outline(r: number): string {
  const teeth = [...Array(teethOf(r)).keys()];
  const points = teeth.flatMap((i) =>
    TOOTH.map(([along, out]) => {
      const a = ((i + along) * FULL) / teeth.length;
      const far = r * UNIT + out;
      return `${(far * Math.cos(a)).toFixed(2)} ${(far * Math.sin(a)).toFixed(2)}`;
    }),
  );
  return `M${points.join("L")}Z`;
}

/** How far each gear of a run turns, by its sign, while the motor turns by 1. */
export function ratesOf({ gears, ways, jams }: Run): number[] {
  if (jams.length > 0) return gears.map(() => 0);
  return gears.map(
    ([, , r], i) => (ways[i] * teethOf(gears[0][2])) / teethOf(r),
  );
}

/**
 * The angles, by the run's index, at which teeth stand in gaps. From the motor
 * outwards each gear goes to the nearest such angle, so what meshes already
 * stays as it is. Gears that touch without a drive mesh too: the first of them
 * keeps its angle. (In a jam not every pair can.)
 */
export function mesh({ gears }: Run, angles: readonly number[]): number[] {
  const turned = [...angles];
  const seen = new Set<number>();
  for (const root of gears.keys()) {
    if (seen.has(root)) continue;
    seen.add(root);
    // The list grows while it is walked.
    const group = [root];
    for (const i of group)
      gears.forEach((gear, j) => {
        const by = gears[i];
        if (seen.has(j) || !isTouching(gear, by)) return;
        seen.add(j);
        group.push(j);
        const way = Math.atan2(gear[1] - by[1], gear[0] - by[0]);
        const pitch = FULL / teethOf(gear[2]);
        // How far the driver's tooth is past the line between the two, in
        // teeth; this gear's gap is as far past it on the other side.
        const past = ((way - turned[i]) * teethOf(by[2])) / FULL;
        const fit = way + Math.PI - (0.5 - past) * pitch;
        turned[j] = fit + Math.round((turned[j] - fit) / pitch) * pitch;
      });
  }
  return turned;
}
