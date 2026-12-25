import type { ComponentChildren } from "preact";
import {
  type Box,
  cellBox,
  type Point,
  project,
  STEP,
  UNIT,
  type View,
} from "../../../core/iso.ts";
import {
  type End,
  type Hop,
  JUMP,
  type Yard,
} from "../../../core/types/bounce-sim.ts";
import { line, xy } from "../../board/faces.ts";
import { type At, type IsoItem, roundness } from "../../board/IsoPicture";
import { blockOn, gemOn } from "../../board/RoomPieces";
import { DELTA, type Dir } from "../../board/steps.ts";
import { leapOf, pointAt, R, restOn, type Vec } from "./flight.ts";
import { type Setup, springsOf } from "./logic.ts";
import "./shapes.css";

// What a Bounce board draws, for the view and the guide: the floor, the springs,
// the basket, the gems, the ball and the way it went.

/** The spring's plate: how high it lies, and half of its width (steps, cells). */
const PLATE = 0.6;
const WIDE = 0.34;
/** The room round a spring in its cell. */
const INSET = 0.14;
const BALL = R * UNIT;

export const topOf = ({ ground }: Yard) => Math.max(...ground) + JUMP + 0.6;

/** The cell of a tapped item, or -1. */
export function cellOf(id: string): number {
  const [kind, i] = id.split(" ");
  return kind === "cell" || kind === "spring" || kind === "gem"
    ? Number(i)
    : -1;
}

/** A ball round `p`. */
const Ball = ({ p }: { p: Point }) => (
  <g transform={`translate(${xy(p)})`}>
    <circle class="bounce-ball" r={BALL} />
    <path class="bounce-ball__seam" d="M-11.8 -4C-5 2 5 2 11.8 -4" />
    <path
      class="bounce-ball__gleam"
      d="M-7.500 -5.200A9.200 9.200 0 0 1 -2.300 -8.900"
    />
  </g>
);

/** A spring with an arrow on its plate; a fixed one is the start's. */
function Spring({ at, dir, isFixed }: { at: At; dir: Dir; isFixed: boolean }) {
  const mid = 0.5 - INSET;
  const flat = roundness(at);
  const ring = (r: number, h: number, name: string) => {
    const p = at(mid, mid, h);
    return (
      <ellipse
        key={h}
        class={name}
        cx={p.x}
        cy={p.y}
        rx={r * UNIT}
        ry={r * UNIT * flat}
      />
    );
  };
  const [dx, dy] = DELTA[dir];
  const p = ([a, b]: readonly [number, number]) =>
    at(mid + dx * a - dy * b, mid + dy * a + dx * b, PLATE);
  const arrow = (
    [
      [-0.24, -0.065],
      [0.02, -0.065],
      [0.02, -0.19],
      [0.27, 0],
      [0.02, 0.19],
      [0.02, 0.065],
      [-0.24, 0.065],
    ] as const
  ).map(p);
  return (
    <g class={isFixed ? "bounce-spring is-fixed" : "bounce-spring"}>
      {ring(WIDE - 0.02, 0.03, "bounce-plate")}
      {[0.14, 0.26, 0.38, 0.5].map((h) => ring(0.2, h, "bounce-coil"))}
      {ring(WIDE, PLATE - 0.07, "bounce-plate is-edge")}
      {ring(WIDE, PLATE, "bounce-plate")}
      <path class="bounce-arrow" d={`${line(arrow)}Z`} />
    </g>
  );
}

const springOn = (
  id: string,
  [x, y, z]: Vec,
  dir: Dir,
  isFixed: boolean,
): IsoItem => ({
  id,
  box: cellBox(x, y, z, z + PLATE, INSET),
  deco: (at) => <Spring at={at} dir={dir} isFixed={isFixed} />,
});

const basketOn = ([x, y, z]: Vec, isFull: boolean): IsoItem => ({
  id: "basket",
  box: cellBox(x, y, z, z + 0.7, 0.1),
  deco: (at) => {
    const flat = roundness(at);
    const [top, low] = [at(0.4, 0.4, 0.7), at(0.4, 0.4, 0)];
    const [wide, foot] = [0.38 * UNIT, 0.27 * UNIT];
    return (
      <>
        <ellipse
          class="bounce-basket is-in"
          cx={top.x}
          cy={top.y}
          rx={wide}
          ry={wide * flat}
        />
        {isFull && <Ball p={{ x: top.x, y: top.y - 2 }} />}
        <path
          class="bounce-basket"
          d={`M${top.x - wide} ${top.y}L${low.x - foot} ${low.y}A${foot} ${foot * flat} 0 0 0 ${low.x + foot} ${low.y}L${top.x + wide} ${top.y}A${wide} ${wide * flat} 0 0 1 ${top.x - wide} ${top.y}Z`}
        />
        {[0.33, 0.68].map((f) => {
          const r = wide + (foot - wide) * f;
          const y1 = top.y + (low.y - top.y) * f;
          return (
            <path
              key={f}
              class="bounce-weave"
              d={`M${top.x - r} ${y1}A${r} ${r * flat} 0 0 0 ${top.x + r} ${y1}`}
            />
          );
        })}
      </>
    );
  },
});

/** The ball with its shade on the floor of the cell under it. */
function ballAt(yard: Yard, [x, y, z]: Vec): IsoItem[] {
  const box: Box = {
    x0: x - R,
    x1: x + R,
    y0: y - R,
    y1: y + R,
    z0: z,
    z1: z + 0.6,
  };
  const [cx, cy] = [Math.floor(x), Math.floor(y)];
  const isOver = cx >= 0 && cy >= 0 && cx < yard.w && cy < yard.h;
  const floor = yard.ground[cy * yard.w + cx] ?? 0;
  const out: IsoItem[] = [
    {
      id: "ball",
      box,
      ghost: true,
      isKept: z >= 0,
      opacity: z < 0 ? Math.max(0, 1 + z / 2) : undefined,
      deco: (at) => {
        const foot = at(R, R, 0);
        return <Ball p={{ x: foot.x, y: foot.y - BALL }} />;
      },
    },
  ];
  if (isOver)
    out.unshift({
      id: "shade",
      box: { ...box, z0: floor, z1: floor },
      ghost: true,
      deco: (at) => {
        const foot = at(R, R, 0);
        return (
          <ellipse
            class="bounce-shade"
            cx={foot.x}
            cy={foot.y}
            rx={BALL}
            ry={BALL * roundness(at)}
          />
        );
      },
    });
  return out;
}

export type Now = {
  /** Where the ball is; at the start when left out, null: in the basket. */
  ball?: Vec | null;
  /** The gems it has touched. */
  taken?: readonly number[];
};

/** Everything on the board; one of a guide may do without a basket (-1). */
export function itemsOf(yard: Yard, setup: Setup, now: Now = {}): IsoItem[] {
  const { w, ground, start, flag, gems } = yard;
  const spot = (cell: number, up = 0): Vec => [
    cell % w,
    Math.floor(cell / w),
    (ground[cell] ?? 0) + up,
  ];
  const { ball = restOn(yard, springsOf(setup), start), taken = [] } = now;
  const has = (cell: number) => setup.some((s) => s.cell === cell);
  return [
    ...ground.map((_, cell) => blockOn(`cell ${cell}`, spot(cell))),
    springOn("start", spot(start), yard.throw, true),
    ...setup.map(({ cell, dir }) =>
      springOn(`spring ${cell}`, spot(cell), dir, false),
    ),
    ...gems
      .filter((cell) => !taken.includes(cell))
      // Over a spring there is room for both.
      .map((cell) => gemOn(`gem ${cell}`, spot(cell, has(cell) ? 0.8 : 0.1))),
    ...(flag < 0 ? [] : [basketOn(spot(flag), ball === null)]),
    ...(ball ? ballAt(yard, ball) : []),
  ];
}

/** Whether a block stands between a point and the viewer. */
export function hiddenIn({ w, h, ground }: Yard, view: View) {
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
  const highest = Math.max(...ground);
  return ([px, py, pz]: Vec): boolean => {
    for (let up = 0.1; pz + up < highest; up += 0.1) {
      const [cx, cy] = [Math.floor(px + dx * up), Math.floor(py + dy * up)];
      const isOn = cx >= 0 && cy >= 0 && cx < w && cy < h;
      if (isOn && pz + up < (ground[cy * w + cx] ?? 0)) return true;
    }
    return false;
  };
}

/** The points of a way are this many to a leap. */
const FINE = 18;

/**
 * The way the ball went, in dots, and a ring where a miss ended: fainter where
 * a block hides it.
 */
export function Way(props: {
  yard: Yard;
  setup: Setup;
  hops: readonly Hop[];
  end: End | null;
  view: View;
}): ComponentChildren {
  const { yard, setup, hops, end, view } = props;
  const springs = springsOf(setup);
  const isHidden = hiddenIn(yard, view);
  /** The middle of a ball that lies there. */
  const mid = ([x, y, z]: Vec): Vec => [x, y, z + R / STEP];
  const parts: { d: string; isBehind: boolean }[] = [];
  for (const hop of hops) {
    const leap = leapOf(yard, springs, hop);
    // Over the edge only the first of the fall is drawn.
    const most = hop.to === -1 ? 0.8 : 1;
    const points = Array.from({ length: FINE + 1 }, (_, n) => {
      const v = mid(pointAt(leap, (n / FINE) * most));
      return { p: project(view, ...v), isBehind: isHidden(v) };
    });
    let from = 0;
    for (let n = 1; n <= FINE; n++) {
      const isBehind = (i: number) =>
        Boolean(points[i - 1]?.isBehind || points[i]?.isBehind);
      if (n < FINE && isBehind(n + 1) === isBehind(n)) continue;
      const d = line(points.slice(from, n + 1).map(({ p }) => p));
      parts.push({ d, isBehind: isBehind(n) });
      from = n;
    }
  }
  const last = hops.at(-1);
  const rest =
    last && end && end !== "in" && end !== "loop" && last.to >= 0
      ? mid(restOn(yard, springs, last.to))
      : null;
  const name = (isBehind: boolean) => (isBehind ? "is-behind" : undefined);
  return (
    <g class="bounce-way">
      {parts.map(({ d, isBehind }, i) => (
        <path key={i} class={name(isBehind)} d={d} />
      ))}
      {rest && (
        <g
          class={`bounce-end ${name(isHidden(rest)) ?? ""}`}
          transform={`translate(${xy(project(view, ...rest))})`}
        >
          <circle r={BALL} />
        </g>
      )}
    </g>
  );
}

/** A spring as an icon, for the ones still to place; gone: only its place. */
export const SpringSign = ({ isLeft }: { isLeft: boolean }) => (
  <svg viewBox="-14 -13 28 26" class="bounce-sign" aria-hidden="true">
    {isLeft ? (
      <>
        <ellipse class="bounce-plate" cy={8} rx={10} ry={3.6} />
        {[5, 1.5, -2].map((y) => (
          <ellipse key={y} class="bounce-coil" cy={y} rx={7} ry={2.6} />
        ))}
        <ellipse class="bounce-plate" cy={-6} rx={12} ry={4.6} />
      </>
    ) : (
      <path
        class="bounce-sign__place"
        d="M-12 -6A12 4.600 0 0 1 12 -6L10 8A10 3.600 0 0 1 -10 8Z"
      />
    )}
  </svg>
);
