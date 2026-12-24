import { HOME_ANGLE, type Point, project, type View } from "../iso.ts";
import type { VerifyResult } from "./common.ts";

// The rules of Slices without zod, for `slice.ts` (after its schema parse) and
// the client's view, whose lazy chunk must not carry zod: the solids, where a
// plane cuts them, and the flat shapes to choose from.
//
// Every solid is convex with its middle at 0; z is up. Lengths are in cells.

export type Vec = readonly [number, number, number];

/** A plane: its direction in whole numbers, and how far from the middle. */
export type Cut = { n: [number, number, number]; d: number };

/** A wrong option: another cut, of this solid unless it names one. */
export type OtherCut = Cut & { solid?: SolidName };
/** The trap: the right cut squeezed as it looks on the screen at the start. */
export type Seen = { seen: true };

export type Row = {
  solid: SolidName;
  cut: Cut;
  wrong: (OtherCut | Seen)[];
  /** The place of the right option, from 0. */
  at: number;
};

/** A level's `data` once it has passed `slice.ts`'s schema. */
export type SliceData = { rows: Row[] };

export const MIN_ROWS = 3;
export const MAX_ROWS = 5;
export const OPTIONS = 4;
/** A number in a plane's direction is no larger. */
export const MAX_N = 3;
export const MAX_D = 3;
/** A smaller cut can't be seen on the solid. */
export const MIN_AREA = 0.35;

/** One side; `round`: a strip of a curved one, which is drawn without lines. */
export type Side = { points: readonly Vec[]; normal: Vec; round?: boolean };

export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const minus = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const times = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k];
export const unit = (a: Vec): Vec => times(a, 1 / Math.hypot(...a));
const next = <T>(all: readonly T[], i: number) =>
  all[(i + 1) % all.length] as T;

/** `n` points round the z axis, the first one `from` steps from x. */
const ring = (n: number, r: number, z: number, from = 0): Vec[] =>
  Array.from({ length: n }, (_, i) => {
    const t = (2 * Math.PI * (i + from)) / n;
    return [r * Math.cos(t), r * Math.sin(t), z];
  });

/** The middle of the solid is at 0, so a side looks away from it. */
function side(points: readonly Vec[], round?: boolean): Side {
  const [a, b, c] = points as [Vec, Vec, Vec];
  const n = unit(cross(minus(b, a), minus(c, a)));
  const normal = dot(n, a) < 0 ? times(n, -1) : n;
  return round ? { points, normal, round } : { points, normal };
}

const pillar = (low: Vec[], high: Vec[], round?: boolean): Side[] => [
  side(low),
  side(high),
  ...low.map((p, i) =>
    side([p, next(low, i), next(high, i), high[i] as Vec], round),
  ),
];
const pointed = (low: Vec[], tip: Vec, round?: boolean): Side[] => [
  side(low),
  ...low.map((p, i) => side([p, next(low, i), tip], round)),
];

/** A round shape has this many corners. */
const ROUND = 48;
const square = (r: number, z: number) => ring(4, r, z, 0.5);
const RADIUS = 1.2;

const TETRA: Vec[] = [
  [1.1, 1.1, 1.1],
  [1.1, -1.1, -1.1],
  [-1.1, 1.1, -1.1],
  [-1.1, -1.1, 1.1],
];

const SOLIDS = {
  cube: pillar(square(Math.SQRT2, -1), square(Math.SQRT2, 1)),
  box: pillar(square(Math.SQRT2, -1.6), square(Math.SQRT2, 1.6)),
  cylinder: pillar(ring(ROUND, 1, -1.2), ring(ROUND, 1, 1.2), true),
  cone: pointed(ring(ROUND, 1.2, -1), [0, 0, 1.4], true),
  // Worked out as what it is: see `cutLines`.
  sphere: [] as Side[],
  pyramid: pointed(square(1.6, -1), [0, 0, 1.4]),
  prism3: pillar(ring(3, 1.4, -1.2), ring(3, 1.4, 1.2)),
  prism6: pillar(ring(6, 1.2, -1), ring(6, 1.2, 1)),
  tetrahedron: TETRA.map((_, i) => side(TETRA.filter((_, j) => j !== i))),
  octahedron: [1.5, -1.5].flatMap((z) =>
    pointed(ring(4, 1.5, 0), [0, 0, z]).slice(1),
  ),
};
export type SolidName = keyof typeof SOLIDS;
export const SOLID_NAMES = Object.keys(SOLIDS) as SolidName[];
export const sidesOf = (solid: SolidName): readonly Side[] => SOLIDS[solid];

/** Two directions in a plane: `u` is level, `v` goes up as steeply as it can. */
export function axesOf(n: Vec): [Vec, Vec] {
  const u = unit(cross(n[0] || n[1] ? [0, 0, 1] : [0, 1, 0], n));
  const v = unit(cross(n, u));
  return [u, v[2] < 0 ? times(v, -1) : v];
}

/** A line of the cut, on a side that looks along `normal`. */
export type CutLine = { a: Vec; b: Vec; normal: Vec };

/** Where a plane meets the sides of a solid, line by line. */
export function cutLines(solid: SolidName, { n: dir, d }: Cut): CutLine[] {
  const n = unit(dir);
  if (solid === "sphere") {
    const r = Math.sqrt(Math.max(0, RADIUS ** 2 - d ** 2));
    const [u, v] = axesOf(n);
    const all = ring(ROUND, r, d).map(
      ([x, y, z]): Vec => [
        x * u[0] + y * v[0] + z * n[0],
        x * u[1] + y * v[1] + z * n[1],
        x * u[2] + y * v[2] + z * n[2],
      ],
    );
    return r === 0
      ? []
      : all.map((a, i) => ({ a, b: next(all, i), normal: unit(a) }));
  }
  return sidesOf(solid).flatMap(({ points, normal }) => {
    const ends = points.flatMap((a, i): Vec[] => {
      const b = next(points, i);
      const [sa, sb] = [dot(a, n) - d, dot(b, n) - d];
      if (Math.abs(sa) < EPS) return [a];
      if (Math.abs(sb) < EPS || sa * sb > 0) return [];
      const t = sa / (sa - sb);
      const way = minus(b, a);
      return [
        [a[0] + t * way[0], a[1] + t * way[1], a[2] + t * way[2]] as const,
      ];
    });
    const [a, b] = ends;
    // More than two: the whole side lies in the plane, which cuts nothing off.
    return a && b && ends.length === 2 ? [{ a, b, normal }] : [];
  });
}

const EPS = 1e-9;

export const areaOf = (shape: readonly Point[]): number =>
  Math.abs(
    shape.reduce((sum, p, i) => {
      const q = next(shape, i);
      return sum + p.x * q.y - q.x * p.y;
    }, 0),
  ) / 2;

/** The same point worked out twice differs a little; that would mix up `hull`. */
const snap = (v: number) => Math.round(v * 1e7) / 1e7;

/** The outline round some points, without corners on a straight line. */
export function hull(points: readonly Point[]): Point[] {
  const all = points
    .map(({ x, y }) => ({ x: snap(x), y: snap(y) }))
    .sort((a, b) => a.x - b.x || a.y - b.y);
  const half = (list: readonly Point[]) => {
    const out: Point[] = [];
    for (const p of list) {
      for (;;) {
        const [a, b] = [out[out.length - 2], out[out.length - 1]];
        if (!a || !b) break;
        const bend = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
        if (bend > 1e-6) break;
        out.pop();
      }
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(all), ...half(all.reverse())];
}

/** The view a level starts with, in true proportions. */
export const HOME: View = { w: 0, h: 0, top: 0, step: 1, angle: HOME_ANGLE };

const cutPoints = (solid: SolidName, cut: Cut): Vec[] =>
  cutLines(solid, cut).flatMap(({ a, b }) => [a, b]);

/** The cut, looked at straight on (y is down, as on a screen). */
export function shapeOf(solid: SolidName, cut: Cut): Point[] {
  const [u, v] = axesOf(unit(cut.n));
  return hull(
    cutPoints(solid, cut).map((p) => ({ x: dot(p, u), y: -dot(p, v) })),
  );
}

/** The cut as it looks on the screen at the start. */
export const seenShape = (solid: SolidName, cut: Cut): Point[] =>
  hull(cutPoints(solid, cut).map(([x, y, z]) => project(HOME, x, y, z)));

/** The shapes to choose from; the right one is at `row.at`. */
export function optionsOf(row: Row): Point[][] {
  const out = row.wrong.map((w) =>
    "seen" in w
      ? seenShape(row.solid, row.cut)
      : shapeOf(w.solid ?? row.solid, w),
  );
  out.splice(row.at, 0, shapeOf(row.solid, row.cut));
  return out;
}

const isWhole = (n: unknown, min: number, max: number): n is number =>
  Number.isInteger(n) && (n as number) >= min && (n as number) <= max;
const isSolid = (name: unknown): name is SolidName =>
  typeof name === "string" && Object.hasOwn(SOLIDS, name);

/** A plane that lies on a side, or takes off next to nothing, is no cut. */
const MIN_DEEP = 0.1;

function isThrough(solid: SolidName, { n, d }: Cut): boolean {
  if (solid === "sphere") return Math.abs(d) <= RADIUS - MIN_DEEP;
  const far = sidesOf(solid).flatMap(({ points }) =>
    points.map((p) => dot(p, unit(n)) - d),
  );
  return Math.min(...far) <= -MIN_DEEP && Math.max(...far) >= MIN_DEEP;
}

function cutProblem(solid: SolidName, cut: unknown): string | null {
  if (typeof cut !== "object" || cut === null) return "cut";
  const { n, d } = cut as Record<string, unknown>;
  if (!Array.isArray(n) || n.length !== 3) return "cut";
  if (!n.every((v) => isWhole(v, -MAX_N, MAX_N))) return "cut";
  if (n.every((v) => v === 0)) return "cut";
  if (typeof d !== "number" || !(Math.abs(d) <= MAX_D)) return "cut";
  if (areaOf(shapeOf(solid, cut as Cut)) < MIN_AREA) return "no-cut";
  return isThrough(solid, cut as Cut) ? null : "no-cut";
}

function rowProblem(row: unknown): string | null {
  if (typeof row !== "object" || row === null) return "row";
  const { solid, cut, wrong, at } = row as Record<string, unknown>;
  if (!isSolid(solid)) return "solid";
  if (!isWhole(at, 0, OPTIONS - 1)) return "at";
  const problem = cutProblem(solid, cut);
  if (problem) return problem;
  if (!Array.isArray(wrong) || wrong.length !== OPTIONS - 1) return "wrong";
  let traps = 0;
  for (const w of wrong) {
    if (typeof w !== "object" || w === null) return "wrong";
    if ("seen" in w) {
      if (w.seen !== true || ++traps > 1) return "seen";
      continue;
    }
    const other = "solid" in w ? w.solid : solid;
    if (!isSolid(other)) return "solid";
    const problem = cutProblem(other, w);
    if (problem) return problem;
  }
  return null;
}

/** The same for every way to write the same plane through the same solid. */
function planeKey(solid: SolidName, { n, d }: Cut): string {
  const sign = Math.sign(n.find((v) => v !== 0) ?? 1);
  const all = [...times(unit(n), sign), d * sign];
  // Adding 0 turns -0 into 0.
  return `${solid} ${all.map((v) => snap(v) + 0).join(" ")}`;
}

/** Why `data` is not a playable level, or null when it is. Never throws. */
export function levelProblem(data: unknown): string | null {
  if (typeof data !== "object" || data === null || Array.isArray(data))
    return "not-an-object";
  const { rows } = data as Record<string, unknown>;
  if (!Array.isArray(rows)) return "rows";
  if (!isWhole(rows.length, MIN_ROWS, MAX_ROWS)) return "rows";
  for (const row of rows) {
    const problem = rowProblem(row);
    if (problem) return problem;
  }
  const texts = rows.map(({ solid, cut }: Row) => planeKey(solid, cut));
  return new Set(texts).size < rows.length ? "equal-rows" : null;
}

/** The right options, one per question. */
export const answersOf = (d: SliceData): number[] => d.rows.map((r) => r.at);

/** Whether every question got its shape. */
export function check(d: SliceData, picks: readonly number[]): VerifyResult {
  if (picks.length !== d.rows.length) return { ok: false, reason: "count" };
  return d.rows.every((row, i) => row.at === picks[i])
    ? { ok: true }
    : { ok: false, reason: "wrong" };
}
