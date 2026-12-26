import { type Point, project, type View } from "../../core/iso.ts";
import { type Room, WELL } from "../../core/room.ts";
import { line } from "./faces.ts";

// A way through the air of a room, drawn over its blocks: which parts of it
// they hide, so that those can be drawn fainter.

type Vec = readonly [x: number, y: number, z: number];

/**
 * The cells of a room. `heights`: how high each is now, with the boxes and lifts
 * on it; a `WELL` hides nothing.
 */
export type Heights = Pick<Room, "w" | "h"> & { heights: readonly number[] };

/** Whether something stands between a point and the viewer. */
export function hiddenIn({ w, h, heights }: Heights, view: View) {
  const tops = heights.map((z) => (z === WELL ? 0 : z));
  // The way to the viewer, for one step up: it stays one point on the screen.
  const o = project(view, 0, 0, 0);
  const [x, y, z] = [
    project(view, 1, 0, 0),
    project(view, 0, 1, 0),
    project(view, 0, 0, 1),
  ].map((p) => ({ x: p.x - o.x, y: p.y - o.y })) as [Point, Point, Point];
  const det = x.x * y.y - y.x * x.y;
  const dx = (y.x * z.y - z.x * y.y) / det;
  const dy = (z.x * x.y - x.x * z.y) / det;
  const highest = Math.max(...tops);
  return ([px, py, pz]: Vec): boolean => {
    for (let up = 0.1; pz + up < highest; up += 0.1) {
      const [cx, cy] = [Math.floor(px + dx * up), Math.floor(py + dy * up)];
      const isOn = cx >= 0 && cy >= 0 && cx < w && cy < h;
      if (isOn && pz + up < (tops[cy * w + cx] ?? 0)) return true;
    }
    return false;
  };
}

/** A way cut where it goes behind a block or comes out again. */
export function partsOf(
  points: readonly { p: Point; isBehind: boolean }[],
): { d: string; isBehind: boolean }[] {
  const last = points.length - 1;
  const isBehind = (i: number) =>
    Boolean(points[i - 1]?.isBehind || points[i]?.isBehind);
  const parts: { d: string; isBehind: boolean }[] = [];
  let from = 0;
  for (let n = 1; n <= last; n++) {
    if (n < last && isBehind(n + 1) === isBehind(n)) continue;
    const d = line(points.slice(from, n + 1).map(({ p }) => p));
    parts.push({ d, isBehind: isBehind(n) });
    from = n;
  }
  return parts;
}
