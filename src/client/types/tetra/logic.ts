import {
  CORNERS,
  type Corner,
  PARTS,
  type Part,
  PLACES,
  PYRAMID,
  startOf,
  type TetraData,
  wayHome,
} from "../../../core/types/tetra-sim.ts";
import type { Puzzle } from "../../board/layerPlay.ts";
import {
  cross,
  dot,
  long,
  plus,
  type Shape,
  times,
  unit,
  type Vec,
} from "../../board/layerShape.ts";

// The pyramid as the board of solids with turning layers wants it. No DOM.

export type { TetraData };

/** The pyramid's edge, in cells of the 3D kit. */
export const EDGE = 6;
/** Its height for an edge of 1. */
const HIGH = Math.sqrt(2 / 3);

/** Its corners round (0, 0, 0): at the first view corner 1 looks at the viewer. */
const AT: readonly Vec[] = [
  [0, 0, EDGE * HIGH * 0.75],
  ...[60, 180, 300].map((degrees): Vec => {
    const a = (degrees * Math.PI) / 180;
    const far = EDGE / Math.sqrt(3);
    return [far * Math.cos(a), far * Math.sin(a), -EDGE * HIGH * 0.25];
  }),
];
const at = (corner: Corner): Vec => AT[corner] ?? [0, 0, 0];

/** The part of a corner that a pull on a sticker so high over its side turns. */
const PART_AT: readonly Part[] = ["b", "r", "t"];
/** From where to where a part goes, as shares of the pyramid's height. */
const REACH: Record<Part, readonly [number, number]> = {
  t: [2 / 3, 1],
  r: [1 / 3, 1],
  b: [0, 1 / 3],
};
/** A tip under the finger must not spin away: the least radius, in cells. */
const LEAST = 0.85;

const cornersOf = (side: Corner) => CORNERS.filter((c) => c !== side);

export const SHAPE: Shape = {
  sides: CORNERS.map((side) => ({
    normal: unit(times(at(side), -1)),
    points: cornersOf(side).map(at),
  })),
  stickers: PLACES.map(({ heights, side }) => {
    const center = CORNERS.reduce<Vec>(
      (sum, c) => plus(sum, at(c), heights[c] / 9),
      [0, 0, 0],
    );
    const normal = unit(times(at(side), -1));
    // It stands like the side itself, or upside down.
    const way = heights.some((h) => h % 3 === 1) ? 1 : -1;
    const middle = times(at(side), -1 / 3);
    const corners = cornersOf(side).map((c) =>
      plus(center, plus(at(c), middle, -1), way / 3),
    );
    // Its picture points to the first corner.
    const v = times(unit(plus(center, corners[0] ?? center, -1)), EDGE / 3);
    return { side, center, u: cross(v, normal), v, corners };
  }),
  grips: Object.fromEntries(
    CORNERS.flatMap((corner) =>
      PARTS.map((part) => {
        const [lo, hi] = REACH[part];
        const high = EDGE * HIGH;
        return [
          `${corner}${part}`,
          {
            axis: unit(at(corner)),
            lo: (lo - 0.25) * high,
            hi: (hi - 0.25) * high,
          },
        ];
      }),
    ),
  ),
  // One part of each corner that its side touches.
  pulls: PLACES.map(({ heights, side }) =>
    cornersOf(side).map((c) => `${c}${PART_AT[Math.floor(heights[c] / 3)]}`),
  ),
  step: 120,
  past: 40,
  // It looks the same after every third of a turn.
  viewStep: 120,
  // From higher up it looks like a kite.
  tilts: [-45, 25],
  back: 0.32,
  // Three ways are nearer to each other than two.
  sure: 14,
  radius: (grip, sticker) => {
    const axis = unit(at(Number(grip[0]) as Corner));
    const { center } = SHAPE.stickers[sticker] ?? { center: axis };
    return Math.max(LEAST, long(plus(center, axis, -dot(center, axis))));
  },
};

export const puzzleOf = (data: TetraData): Puzzle => ({
  solid: PYRAMID,
  start: startOf(data),
  wayHome,
});
