import { CAMERA, HOME_ANGLE, type Point } from "../iso.ts";
import {
  areaOf,
  dot,
  optionsOf,
  type SliceData,
  unit,
  type Vec,
} from "./slice-sim.ts";

// What makes a level of Slices fair: options that can be told apart, planes
// that can be seen, and what an easy level may ask.

/** Directions in which two shapes are compared. */
const AROUND = 180;

/**
 * How far it is from the middle to the edge of a shape of area 1, in every
 * direction.
 */
function profile(shape: readonly Point[]): number[] {
  let [cx, cy, sum] = [0, 0, 0];
  shape.forEach((a, i) => {
    const b = shape[(i + 1) % shape.length] as Point;
    const k = a.x * b.y - b.x * a.y;
    sum += k;
    cx += (a.x + b.x) * k;
    cy += (a.y + b.y) * k;
  });
  const k = 1 / Math.sqrt(areaOf(shape));
  const at = shape.map((p) => ({
    x: (p.x - cx / (3 * sum)) * k,
    y: (p.y - cy / (3 * sum)) * k,
  }));
  return Array.from({ length: AROUND }, (_, i) => {
    const t = (2 * Math.PI * i) / AROUND;
    const [dx, dy] = [Math.cos(t), Math.sin(t)];
    let far = 0;
    at.forEach((a, j) => {
      const b = at[(j + 1) % at.length] as Point;
      const [ex, ey] = [b.x - a.x, b.y - a.y];
      const cross = dx * ey - dy * ex;
      if (Math.abs(cross) < 1e-12) return;
      const r = (a.x * ey - a.y * ex) / cross;
      const s = (a.x * dy - a.y * dx) / cross;
      if (s >= -1e-9 && s <= 1 + 1e-9 && r > far) far = r;
    });
    return far;
  });
}

/** The radius of a circle of area 1: it makes a distance a share. */
const MEAN = 0.56;

/**
 * How different two shapes are, whatever their size, turn and mirror image:
 * 0 for the same one, 0.09 for a square and a regular hexagon.
 */
export function shapeDistance(a: readonly Point[], b: readonly Point[]) {
  const mine = profile(a);
  const other = profile(b);
  let best = Number.POSITIVE_INFINITY;
  for (const list of [other, [...other].reverse()])
    for (let turn = 0; turn < AROUND; turn++) {
      let sum = 0;
      for (let i = 0; i < AROUND; i++)
        sum += Math.abs(
          (mine[i] as number) - (list[(i + turn) % AROUND] as number),
        );
      best = Math.min(best, sum / AROUND);
    }
  return best / MEAN;
}

/** Two options this near to each other look the same. */
export const APART = 0.08;

type Shape = readonly Point[];

/** Every two options that stand beside each other in a question. */
const pairsOf = (d: SliceData): [Shape, Shape][] =>
  d.rows.flatMap((row) =>
    optionsOf(row).flatMap((a, i, all) =>
      all.slice(0, i).map((b): [Shape, Shape] => [a, b]),
    ),
  );

/** How near the two most alike options of the whole level are. */
export const nearest = (d: SliceData): number =>
  Math.min(...pairsOf(d).map(([a, b]) => shapeDistance(a, b)));

/** Two shapes with as many corners are easy to tell apart from here on. */
const FAR = 0.15;
/** More corners than that: a round edge. */
const CORNERS = 12;

/** The options differ in their corners, or else by far. */
export const atAGlance = (d: SliceData): boolean =>
  pairsOf(d).every(
    ([a, b]) =>
      Math.min(a.length, CORNERS) !== Math.min(b.length, CORNERS) ||
      shapeDistance(a, b) >= FAR,
  );

const rad = Math.PI / 180;

/** A plane seen from nearer to its edge than this is only a line. */
const EDGE = Math.sin(20 * rad);

const isSeen = (n: Vec, quarter: number): boolean => {
  const turn = (HOME_ANGLE + 90 * quarter) * rad;
  const flat = Math.cos(CAMERA * rad);
  const toward: Vec = [
    Math.sin(turn) * flat,
    Math.cos(turn) * flat,
    Math.sin(CAMERA * rad),
  ];
  return Math.abs(dot(unit(n), toward)) >= EDGE;
};

/** Whether the planes show in the first view, after a turn, or never. */
export function planesSeen(d: SliceData): "home" | "turned" | "never" {
  const views = (n: Vec) => [0, 1, 2, 3].filter((q) => isSeen(n, q));
  const all = d.rows.map(({ cut }) => views(cut.n));
  if (all.some((v) => v.length === 0)) return "never";
  return all.every((v) => v.includes(0)) ? "home" : "turned";
}

/** Every plane lies level or stands upright, and there is no trap. */
export const isPlain = (d: SliceData): boolean =>
  d.rows.every(
    ({ cut: { n }, wrong }) =>
      ((n[0] === 0 && n[1] === 0) || n[2] === 0) &&
      wrong.every((w) => !("seen" in w)),
  );
