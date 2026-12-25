import { type Point, project, STEP, UNIT } from "../../core/iso.ts";

// The geometry of a solid whose layers turn, for every such type: which parts
// a turn cuts it into, what is seen of them, and what a finger or an arrow on
// a sticker means. No DOM.
//
// The solid stands round (0, 0, 0): x to the right, y toward the viewer, z up,
// all in cells of the 3D kit. A turn of `+` degrees is clockwise as seen from
// the end of its axis.

export type Vec = readonly [x: number, y: number, z: number];

export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
/** a + k * b */
export const plus = (a: Vec, b: Vec, k = 1): Vec => [
  a[0] + k * b[0],
  a[1] + k * b[1],
  a[2] + k * b[2],
];
export const times = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k];
export const long = (a: Vec) => Math.sqrt(dot(a, a));
export const unit = (a: Vec) => times(a, 1 / long(a));
const middle = (points: readonly Vec[]) =>
  times(
    points.reduce((sum, p) => plus(sum, p), [0, 0, 0] as Vec),
    1 / points.length,
  );

const RAD = Math.PI / 180;

/** `p` turned about an axis (one long) through the middle. */
export function spun(p: Vec, axis: Vec, degrees: number): Vec {
  if (degrees === 0) return p;
  const [cos, sin] = [Math.cos(degrees * RAD), Math.sin(degrees * RAD)];
  const flat = plus(times(p, cos), cross(axis, p), sin);
  return plus(flat, axis, dot(axis, p) * (1 - cos));
}

export type Side = { points: readonly Vec[]; normal: Vec };
type Sticker = {
  /** Which of the solid's sides it is on. */
  side: number;
  center: Vec;
  /** Its own two ways, one cell long: its picture is drawn along them. */
  u: Vec;
  v: Vec;
  corners: readonly Vec[];
};
/** What turns as one: all from `lo` to `hi` along the axis. */
export type Grip = { axis: Vec; lo: number; hi: number };
export type Shape = {
  sides: readonly Side[];
  /** In the order of the solid's places. */
  stickers: readonly Sticker[];
  /** By the name of a turn, less its `+` or `-`. */
  grips: Readonly<Record<string, Grip>>;
  /** For each sticker the grips a drag on it may turn. */
  pulls: readonly (readonly string[])[];
  /** Degrees to one turn, and from where on a drag goes on to the next. */
  step: number;
  past: number;
  /** Where it is seen from: degrees to the next view, when not a quarter, and
   * the heights the camera may rest at, from the lowest. */
  viewStep?: number;
  tilts: readonly number[];
  /** How large the second picture is, from behind, in the corner beside it. */
  back: number;
  /** How far a drag goes before it is clear along which line, in units of the
   * drawing; else as soon as it is one. */
  sure?: number;
  /** How far the finger goes for a turn, as the radius of its circle. */
  radius: (grip: string, sticker: number) => number;
};

/** Where the solid is seen from. */
export type Look = { angle: number; tilt?: number };

/** The view of the sides that are turned away, soon as steep as can be. */
export const behind = ({ angle, tilt = 45 }: Look): Look => ({
  angle: angle + 180,
  tilt: Math.min(45, Math.max(-45, -2 * tilt)),
});

export const onScreen = ({ angle, tilt }: Look, [x, y, z]: Vec): Point =>
  project({ w: 0, h: 0, top: 0, angle, tilt }, x, y, z / STEP);

/** The way from the solid to the viewer. */
export function eyeOf({ angle, tilt = 45 }: Look): Vec {
  const flat = Math.cos(tilt * RAD);
  return [
    Math.sin(angle * RAD) * flat,
    Math.cos(angle * RAD) * flat,
    Math.sin(tilt * RAD),
  ];
}

/** Turned to the viewer enough to be of use: a sliver is not. */
const isSeen = (normal: Vec, look: Look) => dot(normal, eyeOf(look)) > 0.15;

/** How far down the middle of the picture is: a solid may be wider below. The
 * same at every angle, or it would sway as the view turns. */
export function middleOf(shape: Shape, { tilt = 45 }: Look): number {
  const [up, flat] = [Math.cos(tilt * RAD), Math.abs(Math.sin(tilt * RAD))];
  const ends = shape.sides
    .flatMap((side) => side.points)
    .map(([x, y, z]) => ({ y: -z * up, r: Math.hypot(x, y) * flat }));
  const top = Math.min(...ends.map((e) => e.y - e.r));
  return ((top + Math.max(...ends.map((e) => e.y + e.r))) / 2) * UNIT;
}

/** A part that a turn cuts the solid into; it bulges nowhere inward. */
export type Slab = {
  sides: readonly Side[];
  stickers: readonly number[];
  isTurning: boolean;
};

const EPS = 1e-6;

/** The part of a side from `lo` to `hi` along an axis. */
function clip(points: readonly Vec[], axis: Vec, lo: number, hi: number) {
  const half = (ps: readonly Vec[], n: Vec, d: number) =>
    ps.flatMap((a, i) => {
      const b = ps[(i + 1) % ps.length] ?? a;
      const [sa, sb] = [dot(a, n) - d, dot(b, n) - d];
      const out = sa >= -EPS ? [a] : [];
      if ((sa > EPS && sb < -EPS) || (sa < -EPS && sb > EPS))
        out.push(plus(a, plus(b, a, -1), sa / (sa - sb)));
      return out;
    });
  return half(half(points, axis, lo), times(axis, -1), -hi);
}

/** The corners in one plane, in a row round their middle. */
function around(points: readonly Vec[], axis: Vec): Vec[] {
  const some = points.filter(
    (p, i) => points.findIndex((q) => long(plus(p, q, -1)) < 1e-4) === i,
  );
  const mid = middle(some);
  const u = unit(plus(some[0] ?? mid, mid, -1));
  const v = cross(axis, u);
  const turn = (p: Vec) => {
    const d = plus(p, mid, -1);
    return Math.atan2(dot(d, v), dot(d, u));
  };
  return some.sort((a, b) => turn(a) - turn(b));
}

/** The parts of the solid for a turn, from the low end of its axis. */
export function slabsOf(shape: Shape, grip: string | null): Slab[] {
  const cut = grip === null ? undefined : shape.grips[grip];
  if (!cut)
    return [
      {
        sides: shape.sides,
        stickers: shape.stickers.map((_, i) => i),
        isTurning: false,
      },
    ];
  const { axis, lo, hi } = cut;
  const ends = shape.sides.flatMap((s) => s.points.map((p) => dot(p, axis)));
  const [least, most] = [Math.min(...ends), Math.max(...ends)];
  return [
    [least, lo],
    [lo, hi],
    [hi, most],
  ].flatMap(([a = 0, b = 0]): Slab[] => {
    if (b - a < EPS) return [];
    const cutOff = shape.sides
      .map((s) => ({ ...s, points: clip(s.points, axis, a, b) }))
      .filter((s) => s.points.length > 2);
    const caps = [a, b].flatMap((d): Side[] => {
      if (d < least + EPS || d > most - EPS) return [];
      const rim = cutOff
        .flatMap((s) => s.points)
        .filter((p) => Math.abs(dot(p, axis) - d) < 1e-4);
      return [
        { points: around(rim, axis), normal: times(axis, d === a ? -1 : 1) },
      ];
    });
    return [
      {
        sides: [...cutOff, ...caps],
        stickers: shape.stickers.flatMap((s, i) => {
          const at = dot(s.center, axis);
          // Those on an end of the solid lie right on it.
          return at > a - EPS && at < b + EPS ? [i] : [];
        }),
        isTurning: a === lo,
      },
    ];
  });
}

/** Whether a sticker is on a side turned to the viewer. */
export const seenOf = (shape: Shape, look: Look, sticker: number) => {
  const side = shape.sides[shape.stickers[sticker]?.side ?? -1];
  return side !== undefined && isSeen(side.normal, look);
};

const isInside = (corners: readonly Point[], p: Point) => {
  const turns = corners.map((a, i) => {
    const b = corners[(i + 1) % corners.length] ?? a;
    return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
  });
  return turns.every((t) => t >= 0) || turns.every((t) => t <= 0);
};

/** The sticker drawn at a point of the solid at rest, gaps included. */
export function stickerAt(shape: Shape, look: Look, p: Point): number | null {
  const i = shape.stickers.findIndex(
    ({ corners }, n) =>
      seenOf(shape, look, n) &&
      isInside(
        corners.map((c) => onScreen(look, c)),
        p,
      ),
  );
  return i < 0 ? null : i;
}

/** A way to pull a sticker: what turns, and where it goes for a `+` turn. */
export type Pull = {
  grip: string;
  /** One long, along the sticker's side. */
  way: Vec;
  /** The same on the screen. */
  on: Point;
};

export function pullsOf(shape: Shape, look: Look, sticker: number): Pull[] {
  const at = shape.stickers[sticker];
  const side = at && shape.sides[at.side];
  if (!at || !side) return [];
  const o = onScreen(look, at.center);
  return (shape.pulls[sticker] ?? []).flatMap((grip) => {
    const axis = shape.grips[grip]?.axis;
    if (!axis) return [];
    const way = unit(cross(axis, side.normal));
    const p = onScreen(look, plus(at.center, way));
    return [{ grip, way, on: { x: p.x - o.x, y: p.y - o.y } }];
  });
}

/** How much two ways on the screen are the same: 1 all, 0 across, -1 against. */
const alike = (a: Point, b: Point) =>
  (a.x * b.x + a.y * b.y) / (Math.hypot(a.x, a.y) * Math.hypot(b.x, b.y) || 1);

/** The pull whose line is nearest to a drag, with its `+` way or against it. */
export const pullOf = (pulls: readonly Pull[], drag: Point): Pull | undefined =>
  [...pulls].sort(
    (a, b) => Math.abs(alike(b.on, drag)) - Math.abs(alike(a.on, drag)),
  )[0];

/** Degrees a part has turned when a finger went `drag` along a pull. */
export function degreesOf(
  shape: Shape,
  sticker: number,
  { grip, on }: Pull,
  drag: Point,
): number {
  const cells = (drag.x * on.x + drag.y * on.y) / (on.x ** 2 + on.y ** 2);
  return cells / shape.radius(grip, sticker) / RAD;
}

/** Whole turns for so many degrees let go. */
export const snapOf = ({ step, past }: Shape, degrees: number) =>
  // `+ 0`: never -0.
  Math.sign(degrees) * Math.floor((Math.abs(degrees) + step - past) / step) + 0;

/** The same turns, the short way round. */
export function foldOf({ step }: Shape, turns: number): number {
  const all = Math.round(360 / step);
  const rest = ((turns % all) + all) % all;
  return rest > all / 2 ? rest - all : rest;
}

const NEXT_TO = new WeakMap<Shape, number[][]>();
/** The stickers that share an edge with each one, round a corner too. */
function besideOf(shape: Shape): readonly (readonly number[])[] {
  const known = NEXT_TO.get(shape);
  if (known) return known;
  const isSame = (a: Vec, b: Vec) => long(plus(a, b, -1)) < 1e-4;
  const all = shape.stickers.map((s, i) =>
    shape.stickers.flatMap((t, j) => {
      if (i === j) return [];
      const shared = s.corners.filter((c) =>
        t.corners.some((d) => isSame(c, d)),
      );
      return shared.length === 2 ? [j] : [];
    }),
  );
  NEXT_TO.set(shape, all);
  return all;
}

/** The sticker in sight next to one, that way on the screen, or null. */
export function besideAt(
  shape: Shape,
  look: Look,
  from: number,
  way: Point,
): number | null {
  const o = onScreen(look, shape.stickers[from]?.center ?? [0, 0, 0]);
  const near = (besideOf(shape)[from] ?? [])
    .filter((i) => seenOf(shape, look, i))
    .map((i) => {
      const p = onScreen(look, shape.stickers[i]?.center ?? [0, 0, 0]);
      return { i, fit: alike({ x: p.x - o.x, y: p.y - o.y }, way) };
    })
    .sort((a, b) => b.fit - a.fit)[0];
  return near && near.fit > 0.3 ? near.i : null;
}

/** The sticker in sight nearest to one; to none: to the middle of the picture. */
export function nearestSeen(
  shape: Shape,
  look: Look,
  from: number | null,
): number {
  if (from !== null && seenOf(shape, look, from)) return from;
  const at =
    shape.stickers[from ?? -1]?.center ??
    times(eyeOf(look), long(shape.stickers[0]?.center ?? [1, 0, 0]));
  const far = shape.stickers.map((s, i) =>
    seenOf(shape, look, i) ? long(plus(s.center, at, -1)) : Infinity,
  );
  return far.indexOf(Math.min(...far));
}

/** An arrow beside a marked sticker: a tap on it makes one turn. */
export type Arrow = {
  grip: string;
  by: 1 | -1;
  center: Vec;
  /** Along the arrow and across it, one cell long. */
  u: Vec;
  v: Vec;
};

/** An arrow's radius, how far it is from its sticker (six of them need more
 * room), and how large its own drawing is, in cells of the kit. */
const ARROW = { r: 0.38, off: 0.2, offSix: 0.3, unit: 1.3 };
/** The radius in its own drawing. */
export const ARROW_R = ARROW.r / ARROW.unit;

export function arrowsOf(shape: Shape, sticker: number): Arrow[] {
  const at = shape.stickers[sticker];
  const normal = shape.sides[at?.side ?? -1]?.normal;
  if (!at || !normal) return [];
  const pulls = pullsOf(shape, { angle: 0 }, sticker);
  const off = pulls.length > 2 ? ARROW.offSix : ARROW.off;
  return pulls.flatMap(({ grip, way }) => {
    // To the sticker's edge that way, and a little on.
    const edge = Math.max(
      ...at.corners.map((c) => dot(plus(c, at.center, -1), way)),
    );
    return ([1, -1] as const).map(
      (by): Arrow => ({
        grip,
        by,
        center: plus(at.center, way, by * (edge + off)),
        u: times(way, by * ARROW.unit),
        v: times(cross(normal, way), by * ARROW.unit),
      }),
    );
  });
}

/** An SVG matrix: a drawing along `u` and `v` round `center`, seen there. */
export function matrixOf(
  look: Look,
  { center, u, v }: { center: Vec; u: Vec; v: Vec },
): [number, number, number, number, number, number] {
  const o = onScreen(look, center);
  const [p, q] = [
    onScreen(look, plus(center, u)),
    onScreen(look, plus(center, v)),
  ];
  return [p.x - o.x, p.y - o.y, q.x - o.x, q.y - o.y, o.x, o.y];
}

/** The arrow under a point, if one is there. */
export function arrowAt(
  arrows: readonly Arrow[],
  look: Look,
  p: Point,
): Arrow | null {
  const hit = arrows.find((arrow) => {
    const [a, b, c, d, e, f] = matrixOf(look, arrow);
    const det = a * d - b * c;
    const [x, y] = [p.x - e, p.y - f];
    return Math.hypot((d * x - c * y) / det, (a * y - b * x) / det) <= ARROW_R;
  });
  return hit ?? null;
}
