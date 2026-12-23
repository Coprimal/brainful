import type { Board, PictureData, State } from "../../../core/picture.ts";
import { blockOf, boardOf } from "../../../core/types/twist-sim.ts";

// The pure part of the twist board that its turns do not cover
// (board/turns.ts). A turn is `on` a block, named after its upper left cell:
// row, then column (`01`); it turns round its dot. No DOM, no i18n.

export type { Board, PictureData, State };
export { blockOf, boardOf };

type Point = { x: number; y: number };

/** The dot in the middle of a block: a corner where four cells meet. */
export const dotOf = (block: string): Point => ({
  x: Number(block[1]) + 1,
  y: Number(block[0]) + 1,
});

/** Every block, row by row. */
export const blocksOf = (n: number): string[] =>
  Array.from(
    { length: (n - 1) ** 2 },
    (_, i) => `${Math.floor(i / (n - 1))}${i % (n - 1)}`,
  );

/** The block whose dot is nearest to a point. */
export function blockAt(n: number, p: Point): string {
  const near = (v: number) => Math.min(Math.max(Math.round(v), 1), n - 1) - 1;
  return `${near(p.y)}${near(p.x)}`;
}

/** A drag this near to the dot has no direction, in cells. */
const CENTER = 0.25;

/** A drag round a dot: how far it went so far, in quarter turns (clockwise is
 * over 0), and the angle it was last seen at, in radians. */
export type Spin = { by: number; last: number | null };

/** The drag one step on, to `p`. */
export function spin(s: Spin, dot: Point, p: Point): Spin {
  const [dx, dy] = [p.x - dot.x, p.y - dot.y];
  if (Math.hypot(dx, dy) < CENTER) return { by: s.by, last: null };
  const now = Math.atan2(dy, dx);
  if (s.last === null) return { by: s.by, last: now };
  const d = now - s.last;
  // The short way round, whatever side of the circle's seam it is on.
  const turn = d - 2 * Math.PI * Math.round(d / (2 * Math.PI));
  return { by: s.by + turn / (Math.PI / 2), last: now };
}

/** A finger never lies still: less than this is no drag, in cells. */
const STILL = 0.12;
/** A drag turns its block after this much, in quarter turns. */
const CHOOSE = 0.08;
/** Under this a press that turned nothing is a tap, in cells. */
const NEAR = 0.3;

/** A press on a block: where it began, how far off it got at most, and
 * whether the block follows the finger yet. */
export type Grip = {
  block: string;
  spin: Spin;
  from: Point;
  far: number;
  held: boolean;
};

export function grab(n: number, p: Point): Grip {
  const block = blockAt(n, p);
  return {
    block,
    spin: spin({ by: 0, last: null }, dotOf(block), p),
    from: p,
    far: 0,
    held: false,
  };
}

/** The press one step on, to `p`. */
export function pull(g: Grip, p: Point): Grip {
  const way = spin(g.spin, dotOf(g.block), p);
  const far = Math.max(g.far, Math.hypot(p.x - g.from.x, p.y - g.from.y));
  const held = g.held || (far >= STILL && Math.abs(way.by) >= CHOOSE);
  return { ...g, spin: way, far, held };
}

/** Four cells meet at a dot, so a tap on it may well cross into another cell:
 * only how far it got tells it from a drag. */
export const isTap = (g: Grip): boolean => !g.held && g.far < NEAR;
