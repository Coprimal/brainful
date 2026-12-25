import type { Point } from "../../core/iso.ts";
import type { At } from "./IsoPicture";

// Drawing on the faces of a box, for decorations.

export const xy = (p: Point) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
export const line = (points: readonly Point[]) =>
  points.map((p, i) => `${i ? "L" : "M"}${xy(p)}`).join("");

/** A point of a face; u and v go from 0 to 1. */
export type OnFace = (u: number, v: number) => Point;

/** Turned so that u goes to the right and v up: signs are never mirrored. */
export function upright(on: OnFace): OnFace {
  const [o, u, v] = [on(0, 0), on(1, 0), on(0, 1)];
  const isMirrored = (u.x - o.x) * (v.y - o.y) - (u.y - o.y) * (v.x - o.x) > 0;
  return isMirrored ? (a, b) => on(1 - a, b) : on;
}

/**
 * The faces of a box that are turned to us, its top last. `at`: from the box's
 * corner, as a decoration gets it.
 */
export function facesOf(at: At, wide: number, high: number): OnFace[] {
  const o = at(0, 0, 0);
  const x = at(1, 0, 0).y > o.y ? wide : 0;
  const y = at(0, 1, 0).y > o.y ? wide : 0;
  const faces: OnFace[] = [
    (u, v) => at(x, u * wide, v * high),
    (u, v) => at(u * wide, y, v * high),
    (u, v) => at(u * wide, v * wide, high),
  ];
  return faces.map(upright);
}
