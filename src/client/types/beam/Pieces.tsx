import { type Point, shadeOf, UNIT } from "../../../core/iso.ts";
import {
  BACK,
  bendOf,
  type Go,
  isMirror,
  joins,
  LEVEL_STEPS as LEVEL,
  type Piece,
  WAY,
} from "../../../core/types/beam-sim.ts";
import { type At, ink, roundness } from "../../board/IsoPicture";

// What stands in one cell of the Light Beam board: tubes, mirrors, crystals and
// the light between them. `at` counts from the cell's corner nearest to 0.

type Vec = readonly [number, number, number];
/** Light in one cell: where it was going, and where to (null: it stops). */
export type Way = { from: Go; to: Go | null };

const xy = (p: Point) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
export const lineOf = (...points: readonly Point[]) =>
  points.map((p, i) => `${i ? "L" : "M"}${xy(p)}`).join("");
const shapeOf = (points: readonly Point[]) => `${lineOf(...points)}Z`;

/** The point `by` cells from the middle of a cell toward one of its sides. */
export const spot = (at: At, go: Go, by: number) => {
  const [x, y, z] = WAY[go];
  return at(0.5 + x * by, 0.5 + y * by, LEVEL * (0.5 + z * by));
};

/** `at` for something that still has `degrees` to turn clockwise. */
function turnedAt(at: At, degrees: number): At {
  if (degrees === 0) return at;
  const sin = Math.sin((-degrees * Math.PI) / 180);
  const cos = Math.cos((-degrees * Math.PI) / 180);
  return (x, y, z) => {
    const [u, v] = [x - 0.5, y - 0.5];
    return at(0.5 + u * cos - v * sin, 0.5 + u * sin + v * cos, z);
  };
}

// ---- mirrors ------------------------------------------------------------

const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const minus = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

/**
 * A prism between two equal outlines, in cells from the middle of its cell.
 * Convex, so the sides turned to us need no order.
 */
function Prism(props: {
  at: At;
  low: readonly Vec[];
  high: readonly Vec[];
  color: string;
  name: string;
}) {
  const { at, low, high, color, name } = props;
  const all = [...low, ...high];
  const mid = [0, 1, 2].map(
    (k) => all.reduce((s, p) => s + (p[k] as number), 0) / all.length,
  ) as unknown as Vec;
  const sides = [
    low,
    high,
    ...low.map((a, i) => {
      const j = (i + 1) % low.length;
      return [a, low[j], high[j], high[i]] as Vec[];
    }),
  ];
  const on = ([x, y, z]: Vec) => at(x + 0.5, y + 0.5, z / 0.8 + LEVEL / 2);
  const o = on([0, 0, 0]);
  return (
    <>
      {sides.map((points, i) => {
        const [a, b, c] = points as [Vec, Vec, Vec];
        let n = cross(minus(b, a), minus(c, a));
        const isOut = dot(n, minus(a, mid)) > 0;
        if (!isOut) n = [-n[0], -n[1], -n[2]];
        const drawn = points.map(on);
        const [p, q, r] = drawn as [Point, Point, Point];
        const bend = (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
        // y goes down on the screen and x, y, z are left-handed there.
        if ((isOut ? bend : -bend) <= 0.01) return null;
        const size = Math.hypot(...n);
        const flat = Math.hypot(n[0], n[1]);
        const right =
          flat < 1e-6 ? 0 : (on([n[0] / flat, n[1] / flat, 0]).x - o.x) / UNIT;
        const shade = flat < 1e-6 ? 0 : (flat / size) * shadeOf(right);
        return (
          <path
            key={i}
            class={name}
            d={shapeOf(drawn)}
            style={{ fill: ink(color, 20 * shade), stroke: ink(color, 34) }}
          />
        );
      })}
    </>
  );
}

const WOOD = "var(--beam-wood)";
const GLASS = "var(--beam-glass)";
/** Half a mirror's width, and half its height. */
const R = 0.34;
const H = 0.36;
/** How thick the glass is, along the edges of the wedge. */
const THICK = 0.2;

/** Turns a point that belongs to a mirror facing south. */
function facing(dir: number, [x, y, z]: Vec): Vec {
  switch ((dir + 2) % 4) {
    case 1:
      return [-y, x, z];
    case 2:
      return [-x, -y, z];
    case 3:
      return [y, -x, z];
    default:
      return [x, y, z];
  }
}

type Outline = readonly (readonly [y: number, z: number])[];
/** A rising mirror from its side: the wooden wedge, and the glass on it. */
const BACKING: Outline = [
  [-R, -H],
  [R - THICK, -H],
  [-R, H - THICK],
];
const FACE: Outline = [
  [R - THICK, -H],
  [R, -H],
  [-R, H],
  [-R, H - THICK],
];

function MirrorBody({ piece, dir, at }: PieceProps) {
  if (bendOf(piece) === "t") {
    const s = dir % 2 ? 1 : -1;
    const [a, b] = [R + 0.02, 0.07];
    // A thin slab on the diagonal; `s` picks which one.
    const low: Vec[] = [
      [a, a * s, -H],
      [a - 2 * b, a * s, -H],
      [-a, -(a - 2 * b) * s, -H],
      [-a, -a * s, -H],
      [-a + 2 * b, -a * s, -H],
      [a, (a - 2 * b) * s, -H],
    ];
    const high = low.map(([x, y]): Vec => [x, y, H]);
    return (
      <Prism at={at} low={low} high={high} color={GLASS} name="beam__glass" />
    );
  }
  const across = (x: number, points: Outline) =>
    points.map(([y, z]) => facing(dir, [x, y, z]));
  return (
    <>
      <Prism
        at={at}
        low={across(-R, BACKING)}
        high={across(R, BACKING)}
        color={WOOD}
        name="beam__wood"
      />
      <Prism
        at={at}
        low={across(-R, FACE)}
        high={across(R, FACE)}
        color={GLASS}
        name="beam__glass"
      />
    </>
  );
}

function Mirror(props: PieceProps & { ways: readonly Way[]; spin: number }) {
  const { piece, ways, at } = props;
  // On which side of the glass or the wood the light is.
  const o = at(0.5, 0.5, 0).y;
  const isNear = ({ from, to }: Way) => {
    const [[x, y], [u, v]] = [WAY[BACK[from]], to ? WAY[to] : [0, 0]];
    return at(0.5 + x + u, 0.5 + y + v, 0).y > o;
  };
  // The glass of a rising one is a slope: light that it bends is in front of it
  // when the slope is turned to us.
  const isToUs = ({ from, to }: Way) => {
    const [x, y] = WAY[to === "A" ? BACK[from] : (to ?? "A")];
    const [o, a, b] = [
      at(0, 0, 0),
      at(-y * R, x * R, 0),
      at(-x * R, -y * R, H / 0.8),
    ];
    return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x) > 0;
  };
  // Light that lands on the top of an upright one is in front as well.
  const isFront = (w: Way) =>
    bendOf(piece) === "u" && w.to !== null
      ? isToUs(w)
      : w.from === "B" || isNear(w);
  return (
    <>
      <Light piece={piece} ways={ways.filter((w) => !isFront(w))} at={at} />
      <MirrorBody piece={piece} dir={props.dir} at={turnedAt(at, props.spin)} />
      <Light piece={piece} ways={ways.filter(isFront)} at={at} />
    </>
  );
}

// ---- tubes --------------------------------------------------------------

/** Where the corner of a tube begins, from the middle of its cell. */
const CURVE = 0.36;
/** Half a tube's width, in cells. */
const TUBE = 0.115;
/** Where a tube ends, from the middle of its cell. */
const END = 0.45;

/** From one side of a cell to another, with a round corner. */
const elbow = (at: At, a: Go, b: Go, end: number, curve: number) =>
  `M${xy(spot(at, a, end))}L${xy(spot(at, a, curve))}Q${xy(spot(at, a, 0))} ${xy(spot(at, b, curve))}L${xy(spot(at, b, end))}`;

/** The open end of a tube: a ring round its axis. */
function mouth(at: At, go: Go): string {
  const [x, y, z] = WAY[go];
  const on = Array.from({ length: 16 }, (_, i) => {
    const t = (i * Math.PI) / 8;
    const [c, s] = [Math.cos(t) * TUBE, Math.sin(t) * TUBE];
    const [dx, dy, dz] = z ? [c, s, 0] : y ? [c, 0, s] : [0, c, s];
    return at(
      0.5 + x * END + dx,
      0.5 + y * END + dy,
      LEVEL * (0.5 + z * END) + dz / 0.8,
    );
  });
  return shapeOf(on);
}

function Tubes(props: PieceProps & { ways: readonly Way[]; spin: number }) {
  const { piece, dir, ways } = props;
  const at = turnedAt(props.at, props.spin);
  const mid = at(0.5, 0.5, LEVEL / 2);
  const isNear = (go: Go) =>
    go === "A" || (go !== "B" && spot(at, go, END).y > mid.y);
  const tubes = joins(piece, dir)
    .map(([a, b]) => ({ a, b, y: spot(at, a, 1).y + spot(at, b, 1).y }))
    .sort((p, q) => p.y - q.y);
  const isIn = (w: Way, a: Go, b: Go) =>
    w.to !== null && [BACK[w.from], w.to].every((g) => g === a || g === b);
  const lost = ways.filter((w) => w.to === null);
  const stopped = (isFront: boolean) => (
    <Light
      piece={piece}
      ways={lost.filter((w) => isNear(BACK[w.from]) === isFront)}
      at={props.at}
    />
  );
  return (
    <>
      {stopped(false)}
      {tubes.map(({ a, b }) => {
        const d = elbow(at, a, b, END, CURVE);
        const isLit = ways.some((w) => isIn(w, a, b));
        const ends = [a, b];
        const ring = (go: Go) => (
          <path
            key={go}
            class={isNear(go) ? "beam__mouth" : "beam__mouth is-back"}
            d={mouth(at, go)}
          />
        );
        return (
          <g key={a} class={isLit ? "is-lit" : undefined}>
            {ends.filter((g) => !isNear(g)).map(ring)}
            <path class="beam__tube is-edge" d={d} />
            <path class="beam__tube" d={d} />
            {/* Seen through the glass: softer than out in the open. */}
            {isLit && <path class="beam__inside" d={d} />}
            {ends.filter(isNear).map(ring)}
            {isLit &&
              ends.map((g) => (
                <Beam
                  key={g}
                  d={lineOf(spot(props.at, g, END), spot(props.at, g, 0.5))}
                />
              ))}
          </g>
        );
      })}
      {stopped(true)}
    </>
  );
}

// ---- light --------------------------------------------------------------

/** The light's line through a cell; `piece`: what it meets there. */
export function wayAt(at: At, { from, to }: Way, piece: Piece): string {
  const a = BACK[from];
  const isOpen = piece === "." || isMirror(piece);
  if (to && to !== from) return elbow(at, a, to, 0.5, isOpen ? 0 : CURVE);
  const end = to ? spot(at, to, 0.5) : spot(at, a, isOpen ? R : TUBE);
  return lineOf(spot(at, a, 0.5), end);
}

export const Beam = ({ d }: { d: string }) => (
  <>
    <path class="beam__glow" d={d} />
    <path class="beam__light" d={d} />
  </>
);

export const Light = (props: {
  ways: readonly Way[];
  piece: Piece;
  at: At;
}) => (
  <>
    {props.ways.map((w) => (
      <Beam key={w.from} d={wayAt(props.at, w, props.piece)} />
    ))}
  </>
);

// ---- what stands in a cell ----------------------------------------------

type PieceProps = {
  piece: Piece;
  /** Its own turn and its pillar's, in quarters. */
  dir: number;
  at: At;
};

/** One level of a pillar. */
export function Part(
  props: PieceProps & {
    ways: readonly Way[];
    /** How far the pillar still has to turn, in degrees. */
    spin?: number;
    /** Nothing above it: the axle ends here. */
    isTop?: boolean;
  },
) {
  const { piece, dir, at, ways, spin = 0 } = props;
  const Body = isMirror(piece) ? Mirror : Tubes;
  return (
    <>
      {/* It holds the levels together: they turn round it. */}
      <path
        class="beam__axle"
        d={lineOf(
          at(0.5, 0.5, 0),
          at(0.5, 0.5, props.isTop ? LEVEL / 2 : LEVEL),
        )}
      />
      {piece === "." ? (
        <Light piece={piece} ways={ways} at={at} />
      ) : (
        <Body piece={piece} dir={dir} ways={ways} at={at} spin={spin} />
      )}
    </>
  );
}

/** Half a crystal's width in cells, and half its height in steps. */
const GEM = 0.24;
const GEM_H = 0.36;

export function Crystal({ at, isLit }: { at: At; isLit: boolean }) {
  const c = at(0.5, 0.5, LEVEL / 2);
  const top = at(0.5, 0.5, LEVEL / 2 + GEM_H);
  const low = at(0.5, 0.5, LEVEL / 2 - GEM_H);
  const wide = GEM * UNIT;
  const left = { x: c.x - wide, y: c.y };
  const right = { x: c.x + wide, y: c.y };
  // The corners in front and behind: from high above it is as deep as wide.
  const deep =
    wide * Math.max(0.1, 0.35 + 2.4 * (roundness(at) - Math.SQRT1_2));
  const mid = { x: c.x - wide * 0.25, y: c.y + deep };
  const back = { x: c.x + wide * 0.25, y: c.y - deep };
  return (
    <g class={isLit ? "beam__crystal is-lit" : "beam__crystal"}>
      {isLit && (
        <g class="beam__rays">
          {Array.from({ length: 8 }, (_, i) => {
            const t = ((i + 0.5) * Math.PI) / 4;
            const [x, y] = [Math.cos(t), Math.sin(t)];
            const on = (r: number) => ({
              x: c.x + x * r,
              y: c.y + y * (r + 3),
            });
            return <path key={i} d={lineOf(on(22), on(29))} />;
          })}
        </g>
      )}
      <path class="is-2" d={shapeOf([low, left, mid])} />
      <path class="is-3" d={shapeOf([low, mid, right])} />
      <path class="is-1" d={shapeOf([top, left, back])} />
      <path class="is-2" d={shapeOf([top, back, right])} />
      <path class="is-1" d={shapeOf([top, left, mid])} />
      <path class="is-2" d={shapeOf([top, mid, right])} />
    </g>
  );
}
