// The geometry of the 3D boards: boxes on a grid, seen from a camera that
// looks down on them (or up, from below the floor) and can walk round. No DOM. Grid units: a cell is 1
// wide (x to the right, y toward the viewer at angle 0), z is counted in
// steps. Board units: about 1 px (UNIT to a cell's edge).

export type Dir = "U" | "D" | "L" | "R";
export type Point = { x: number; y: number };

export type Box = {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z0: number;
  z1: number;
};

export type View = {
  /** The grid, in cells. */
  w: number;
  h: number;
  /** The highest point ever drawn, in steps. */
  top: number;
  /** How far the board is turned, in degrees (HOME_ANGLE at the start). */
  angle: number;
  /** How high the camera stands, in degrees, when not CAMERA; under 0: below the floor. */
  tilt?: number;
  /** A step's height in cells, when not STEP. */
  step?: number;
  /** Moves the whole drawing, in board units: see `turnedView`. */
  off?: Point;
};

/** Board units to a cell's edge. */
export const UNIT = 56;
export const HOME_ANGLE = 30;
/** How high the camera stands at the start, in degrees. */
export const CAMERA = 45;
/** Where a board turned up or down comes to rest: from low, home, from high. */
export const TILTS: readonly number[] = [25, CAMERA, 70];
/** The same for a building without a floor: also from below. */
export const TILTS_ALL_ROUND: readonly number[] = [-CAMERA, ...TILTS];
export const STEP = 0.8;
/** How far the floor's slabs reach below 0, in steps. */
export const BASE = 0.3;
/** Room around the drawing, in board units. */
const MARGIN = 4;

const rad = (degrees: number) => (degrees * Math.PI) / 180;

/** The box over cell (x, y), `inset` smaller on each side. */
export function cellBox(
  x: number,
  y: number,
  z0: number,
  z1: number,
  inset = 0,
): Box {
  return {
    x0: x + inset,
    x1: x + 1 - inset,
    y0: y + inset,
    y1: y + 1 - inset,
    z0,
    z1,
  };
}

/** Where a grid point is drawn; the middle of the floor is at (0, 0). */
export function project(view: View, x: number, y: number, z: number): Point {
  const sin = Math.sin(rad(view.angle));
  const cos = Math.cos(rad(view.angle));
  const camera = rad(view.tilt ?? CAMERA);
  const dx = x - view.w / 2;
  const dy = y - view.h / 2;
  const up = z * (view.step ?? STEP) * Math.cos(camera);
  return {
    x: (dx * cos - dy * sin) * UNIT + (view.off?.x ?? 0),
    y:
      ((dx * sin + dy * cos) * Math.sin(camera) - up) * UNIT +
      (view.off?.y ?? 0),
  };
}

/** The upright line at (x, y) that parts of a board turn about. */
export type Pivot = { x: number; y: number };

/**
 * A box on its way round a pivot: `by` degrees, clockwise as seen from above,
 * from where its box says. Boxes with the same `id` turn as one.
 */
export type Turn = Pivot & { id: string; by: number };

/** For each box its turn, if it has one. */
export type Turns = readonly (Turn | undefined)[];

/** How far what turns reaches from its pivot: a square of 3x3 cells. */
const REACH = 1.5;

/** (x, y) after `quarters` clockwise turns about the pivot. */
export function quarterTurn(p: Point, pivot: Pivot, quarters: number): Point {
  let [dx, dy] = [p.x - pivot.x, p.y - pivot.y];
  for (let n = ((quarters % 4) + 4) % 4; n > 0; n--) [dx, dy] = [-dy, dx];
  return { x: pivot.x + dx, y: pivot.y + dy };
}

function turnedBox(b: Box, pivot: Pivot, quarters: number): Box {
  const p = quarterTurn({ x: b.x0, y: b.y0 }, pivot, quarters);
  const q = quarterTurn({ x: b.x1, y: b.y1 }, pivot, quarters);
  return {
    ...b,
    x0: Math.min(p.x, q.x),
    x1: Math.max(p.x, q.x),
    y0: Math.min(p.y, q.y),
    y1: Math.max(p.y, q.y),
  };
}

/**
 * What a box sees that has turned: to look at it from `view` is to look at the
 * box as it lay before from a camera that went the other way round the pivot.
 */
export function turnedView(view: View, turn: Turn | undefined): View {
  if (!turn || turn.by === 0) return view;
  const own = { ...view, angle: view.angle + turn.by };
  const [to, from] = [view, own].map((v) => project(v, turn.x, turn.y, 0)) as [
    Point,
    Point,
  ];
  const { x, y } = view.off ?? { x: 0, y: 0 };
  return { ...own, off: { x: x + to.x - from.x, y: y + to.y - from.y } };
}

/** `x` and `y` are the sides that look along that grid axis. */
export type Side = "top" | "bottom" | "x" | "y";

export type Face = {
  side: Side;
  points: Point[];
  /** 0 for the top, up to 1 for the darkest side; changes evenly in a turn round. */
  shade: number;
};

/** A side this near to edge-on is not drawn. */
const EDGE_ON = 0.01;
/** The two shades of the home view, from how far a side looks to the right. */
const LIGHT = 0.55;
/** Lighter than every side, so that the edges show. */
const BOTTOM_SHADE = 0.25;
/** Whether the camera looks up at the boxes. */
export const isFromBelow = (view: View) => (view.tilt ?? CAMERA) < 0;
/** The shade of an upright side; `right`: -1 looks left, 1 right. */
export const shadeOf = (right: number) => {
  const from = -Math.sin(rad(HOME_ANGLE));
  const to = Math.cos(rad(HOME_ANGLE));
  const share = Math.min(1, Math.max(0, (right - from) / (to - from)));
  return LIGHT + (1 - LIGHT) * share;
};

/** The faces turned to the viewer: one or two sides, then the top or the bottom. */
export function facesOf(view: View, b: Box): Face[] {
  const sin = Math.sin(rad(view.angle));
  const cos = Math.cos(rad(view.angle));
  const at = (x: number, y: number, z: number) => project(view, x, y, z);
  const out: Face[] = [];
  if (b.z1 > b.z0 && Math.abs(sin) > EDGE_ON) {
    const x = sin > 0 ? b.x1 : b.x0;
    const points = [
      at(x, b.y0, b.z0),
      at(x, b.y1, b.z0),
      at(x, b.y1, b.z1),
      at(x, b.y0, b.z1),
    ];
    out.push({ side: "x", points, shade: shadeOf(Math.sign(sin) * cos) });
  }
  if (b.z1 > b.z0 && Math.abs(cos) > EDGE_ON) {
    const y = cos > 0 ? b.y1 : b.y0;
    const points = [
      at(b.x0, y, b.z0),
      at(b.x1, y, b.z0),
      at(b.x1, y, b.z1),
      at(b.x0, y, b.z1),
    ];
    out.push({ side: "y", points, shade: shadeOf(-Math.sign(cos) * sin) });
  }
  const isBelow = isFromBelow(view);
  const z = isBelow ? b.z0 : b.z1;
  const points = [
    at(b.x0, b.y0, z),
    at(b.x1, b.y0, z),
    at(b.x1, b.y1, z),
    at(b.x0, b.y1, z),
  ];
  out.push(
    isBelow
      ? { side: "bottom", points, shade: BOTTOM_SHADE }
      : { side: "top", points, shade: 0 },
  );
  return out;
}

/** Rounding of the grid (a step of 0.8, a third of a cell) stays below it. */
const EPS = 1e-6;

/** The part of the drawing a box takes up. */
export function extent(view: View, b: Box) {
  const all = [b.x0, b.x1].flatMap((x) =>
    [b.y0, b.y1].flatMap((y) =>
      [b.z0, b.z1].map((z) => project(view, x, y, z)),
    ),
  );
  const xs = all.map((p) => p.x);
  const ys = all.map((p) => p.y);
  return {
    left: Math.min(...xs),
    right: Math.max(...xs),
    top: Math.min(...ys),
    bottom: Math.max(...ys),
  };
}

/** `orderBoxes` for boxes that all lie along the grid. */
function orderAligned(
  view: View,
  boxes: readonly Box[],
  drawn = boxes,
): number[] {
  const sin = Math.sin(rad(view.angle));
  const cos = Math.cos(rad(view.angle));
  const isBelow = isFromBelow(view);
  /** Some plane has a on its far side and b on its near side. */
  const isBehind = (a: Box, b: Box) =>
    (isBelow ? b.z1 <= a.z0 + EPS : a.z1 <= b.z0 + EPS) ||
    (sin >= 0 ? a.x1 <= b.x0 + EPS : b.x1 <= a.x0 + EPS) ||
    (cos >= 0 ? a.y1 <= b.y0 + EPS : b.y1 <= a.y0 + EPS);
  const seen = drawn.map((b) => extent(view, b));
  const meet = (i: number, j: number) => {
    const [a, b] = [seen[i], seen[j]];
    return (
      a !== undefined &&
      b !== undefined &&
      a.left < b.right - 0.01 &&
      b.left < a.right - 0.01 &&
      a.top < b.bottom - 0.01 &&
      b.top < a.bottom - 0.01
    );
  };
  const out: number[] = [];
  const done = new Set<number>();
  const visit = (j: number) => {
    if (done.has(j)) return;
    done.add(j);
    const b = boxes[j] as Box;
    boxes.forEach((a, i) => {
      if (i !== j && meet(i, j) && isBehind(a, b) && !isBehind(b, a)) visit(i);
    });
    out.push(j);
  };
  for (let i = 0; i < boxes.length; i++) visit(i);
  return out;
}

/**
 * The indexes of the boxes from back to front. Box a goes before b only when b
 * can cover a and a cannot cover b. Boxes that run through each other have no
 * such order; every box is listed once all the same.
 *
 * Half way through a turn, boxes do not lie along the grid. Those that turn as
 * one stay inside their square of 3x3 cells, so they take their place among
 * the others as one box of that size, and their own order is that of the grid
 * they turn with. For that each has to end a little inside its cell.
 *
 * `drawn`: what the boxes take up, where that is more than their place in the
 * order; only while none turns.
 */
export function orderBoxes(
  view: View,
  boxes: readonly Box[],
  turns: Turns = [],
  drawn = boxes,
): number[] {
  if (!turns.some(Boolean)) return orderAligned(view, boxes, drawn);
  const all: { box: Box; parts: number[] }[] = [];
  const groups = new Map<string, number[]>();
  boxes.forEach((box, i) => {
    const turn = turns[i];
    const quarters = (turn?.by ?? 0) / 90;
    if (!turn) all.push({ box, parts: [i] });
    else if (Math.abs(quarters - Math.round(quarters)) < EPS)
      all.push({
        box: turnedBox(box, turn, Math.round(quarters)),
        parts: [i],
      });
    else groups.set(turn.id, [...(groups.get(turn.id) ?? []), i]);
  });
  for (const parts of groups.values()) {
    const first = turns[parts[0] as number] as Turn;
    // Whole quarters apart: a rider, and an arm that has more turns to go.
    const own = parts.map((i) =>
      turnedBox(
        boxes[i] as Box,
        first,
        Math.round(((turns[i] as Turn).by - first.by) / 90),
      ),
    );
    all.push({
      box: {
        x0: first.x - REACH,
        x1: first.x + REACH,
        y0: first.y - REACH,
        y1: first.y + REACH,
        z0: Math.min(...own.map((b) => b.z0)),
        z1: Math.max(...own.map((b) => b.z1)),
      },
      parts: orderAligned(turnedView(view, first), own).map(
        (i) => parts[i] as number,
      ),
    });
  }
  return orderAligned(
    view,
    all.map((a) => a.box),
  ).flatMap((i) => all[i]?.parts ?? []);
}

/** Whether a point lies in a convex polygon, its edges included. */
function isIn(points: readonly Point[], p: Point): boolean {
  let left = false;
  let right = false;
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length] as Point;
    const side = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
    if (side > EPS) left = true;
    if (side < -EPS) right = true;
  });
  return !(left && right);
}

export type Hit = { box: number; side: Side };

/** `pickBox` for many points of one picture. */
function picker(
  view: View,
  boxes: readonly Box[],
  turns: Turns = [],
): (p: Point) => Hit | null {
  const front = orderBoxes(view, boxes, turns).reverse();
  const faces = boxes.map((b, i) => facesOf(turnedView(view, turns[i]), b));
  return (p) => {
    for (const box of front) {
      const hit = faces[box]?.find((f) => isIn(f.points, p));
      if (hit) return { box, side: hit.side };
    }
    return null;
  };
}

/** The front-most face under a point of the drawing. */
export function pickBox(
  view: View,
  boxes: readonly Box[],
  point: Point,
  turns?: Turns,
): Hit | null {
  return picker(view, boxes, turns)(point);
}

export type ViewSize = {
  /** The viewBox, in board units. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** How wide it is shown, in px. */
  px: number;
};

/** The room a board needs from one height of the camera, at every angle. */
function roomAt(view: View, tilt: number) {
  const camera = rad(tilt);
  const rise = (view.step ?? STEP) * Math.cos(camera) * UNIT;
  const across = (Math.hypot(view.w, view.h) / 2) * UNIT;
  const deep = across * Math.abs(Math.sin(camera));
  return {
    y: -deep - view.top * rise - MARGIN,
    width: 2 * (across + MARGIN),
    height: 2 * (deep + MARGIN) + (view.top + BASE) * rise,
  };
}

/**
 * The part of the drawing to show. On the page it has the same size at every
 * angle and tilt, so a turn moves nothing: from high above, where a board needs
 * more room, it is drawn a little smaller.
 */
export function viewSize(view: View, maxWidth: number): ViewSize {
  const home = roomAt(view, CAMERA);
  const now = roomAt(view, view.tilt ?? CAMERA);
  const more = Math.max(1, now.height / home.height);
  const width = home.width * more;
  const height = home.height * more;
  return {
    x: -width / 2,
    y: now.y - (height - now.height) / 2,
    width,
    height,
    px: Math.min(maxWidth, home.width),
  };
}

const DELTA: [Dir, number, number][] = [
  ["U", 0, -1],
  ["D", 0, 1],
  ["L", -1, 0],
  ["R", 1, 0],
];

/**
 * The grid direction that looks most like a movement of (dx, dy) on screen, or
 * null when it is shorter than `min`. During a turn ask with the angle the
 * board turns to: half way two directions look alike.
 */
export function screenDir(
  view: View,
  dx: number,
  dy: number,
  min = 0,
): Dir | null {
  const length = Math.hypot(dx, dy);
  if (length === 0 || length < min) return null;
  const from = project(view, 0, 0, 0);
  let best: Dir | null = null;
  let most = Number.NEGATIVE_INFINITY;
  for (const [dir, x, y] of DELTA) {
    const to = project(view, x, y, 0);
    const [ax, ay] = [to.x - from.x, to.y - from.y];
    const near = (ax * dx + ay * dy) / Math.hypot(ax, ay);
    if (near > most) [best, most] = [dir, near];
  }
  return best;
}

/** Where a face is looked at: a 5x5 grid of points on it. */
const SAMPLES = [0.1, 0.3, 0.5, 0.7, 0.9];

/**
 * The share of box `i` that no other box covers: of its top, or of all the
 * faces turned to the viewer.
 */
export function seenShare(
  view: View,
  boxes: readonly Box[],
  i: number,
  faces: "top" | "all",
): number {
  const box = boxes[i];
  if (!box) return 0;
  const pick = picker(view, boxes);
  let seen = 0;
  let all = 0;
  for (const { side, points } of facesOf(view, box)) {
    if (faces === "top" && side !== "top") continue;
    const [a, b, , d] = points as [Point, Point, Point, Point];
    for (const u of SAMPLES) {
      for (const v of SAMPLES) {
        all++;
        const hit = pick({
          x: a.x + (b.x - a.x) * u + (d.x - a.x) * v,
          y: a.y + (b.y - a.y) * u + (d.y - a.y) * v,
        });
        if (hit?.box === i) seen++;
      }
    }
  }
  return seen / all;
}
