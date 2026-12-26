import {
  AXES,
  type Axis,
  cubeOf,
  type FacesData,
  lookOf,
  partsOf,
  startOf,
  type Vec,
  wayHome,
} from "../../../core/types/faces-sim.ts";
import type { Puzzle } from "../../board/layerPlay.ts";
import { cross, plus, type Shape, times } from "../../board/layerShape.ts";

// The cube as the board of solids with turning layers wants it. No DOM.

export { cubeOf, type FacesData };

/** The cube's edge in the guide's pictures, in cells of the 3D kit. */
const EDGE = 4;
/** The same on the board, where fewer stickers need less room. */
export const edgeOf = (size: number) => (size > 2 ? 3.4 : 2.7);

const unitOf = (axis: Axis): Vec => [
  axis === 0 ? 1 : 0,
  axis === 1 ? 1 : 0,
  axis === 2 ? 1 : 0,
];

const SHAPES: Partial<Record<string, Shape>> = {};
/** The cube of a size round (0, 0, 0), worked out once. */
export function shapeOf(size: number, edge = EDGE): Shape {
  const name = `${size} ${edge}`;
  const known = SHAPES[name];
  if (known) return known;
  const cell = edge / size;
  const half = edge / 2;
  const square = (center: Vec, u: Vec, v: Vec): Vec[] =>
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([a = 0, b = 0]) => plus(plus(center, u, a / 2), v, b / 2));
  // The way a sticker looks, and its side's two edges.
  const frame = (axis: Axis, way: number, long: number) => {
    const normal = times(unitOf(axis), way);
    const u = times(unitOf(((axis + 1) % 3) as Axis), long);
    return { normal, u, v: cross(normal, u) };
  };
  const shape: Shape = {
    sides: ([0, 1, 2] as const).flatMap((axis) =>
      [-1, 1].map((way) => {
        const { normal, u, v } = frame(axis, way, edge);
        return { normal, points: square(times(normal, half), u, v) };
      }),
    ),
    stickers: cubeOf(size).places.map((p, i) => {
      const { u, v } = frame(p.axis, p.way, cell);
      const mid = p.at.map((n) => (n + 0.5) * cell - half) as unknown as Vec;
      const center = plus(mid, lookOf(p), cell / 2);
      return {
        side: cubeOf(size).sideOf[i] ?? 0,
        center,
        u,
        v,
        corners: square(center, u, v),
      };
    }),
    grips: Object.fromEntries(
      AXES.flatMap((name, axis) =>
        Array.from({ length: size }, (_, layer) => [
          `${name}${layer}`,
          {
            axis: unitOf(axis as Axis),
            lo: layer * cell - half,
            hi: (layer + 1) * cell - half,
          },
        ]),
      ),
    ),
    // A layer of each of the two lines along its side.
    pulls: cubeOf(size).places.map((p) =>
      AXES.flatMap((name, axis) =>
        axis === p.axis ? [] : [`${name}${p.at[axis]}`],
      ),
    ),
    step: 90,
    past: 30,
    // From higher up its sides are slivers.
    tilts: [-45, 25, 45],
    back: 0.96 / edge,
    radius: () => half,
  };
  SHAPES[name] = shape;
  return shape;
}

export const puzzleOf = (data: FacesData): Puzzle => {
  const solid = cubeOf(data.size);
  return {
    solid,
    start: startOf(data),
    wayHome: (s) => wayHome(solid, s),
  };
};

/** The words for a layer: which axis, and from its low end, the middle, or its
 * high end. */
export const layerOf = (size: number, grip: string) => {
  const { axis, layer } = partsOf(grip);
  const at = layer === 0 ? "low" : layer === size - 1 ? "high" : "middle";
  return `${AXES[axis]}.${at}` as const;
};
