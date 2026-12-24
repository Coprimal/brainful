import type { ComponentChildren } from "preact";
import { useState } from "preact/hooks";
import {
  BASE,
  cellBox,
  type Point,
  project,
  UNIT,
  type View,
} from "../../core/iso.ts";
import {
  beside,
  canWalk,
  DIRS,
  type Move,
  parseRoom,
  type Room,
  type RoomGame,
  topOf,
} from "../../core/room.ts";
import { IsoBoard } from "../board/IsoBoard";
import { type At, type IsoItem, ink, roundness } from "../board/IsoPicture";
import type { Spot } from "../board/isoTurn";
import { RoomBoard } from "../board/RoomBoard";
import type { ViewProps } from "../types/registry";
import { Icon } from "../ui/Icon";
import "./forces-specimen.css";

// Look gate of six planned types, for now on the styleguide only: each shows
// one force just before and just after it acts. Nothing here is a game.

type Vec = readonly [x: number, y: number, z: number];

const xy = (p: Point) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
const line = (points: readonly Point[]) =>
  points.map((p, i) => `${i ? "L" : "M"}${xy(p)}`).join("");

const WOOD = "color-mix(in oklab, var(--board-sym-a) 62%, var(--board-cell))";

// ---- faces and signs ----------------------------------------------------

type OnFace = (u: number, v: number) => Point;

/** Turned so that u goes to the right and v up: signs are never mirrored. */
function upright(on: OnFace): OnFace {
  const [o, u, v] = [on(0, 0), on(1, 0), on(0, 1)];
  const isMirrored = (u.x - o.x) * (v.y - o.y) - (u.y - o.y) * (v.x - o.x) > 0;
  return isMirrored ? (a, b) => on(1 - a, b) : on;
}

/** The three faces of a box that are turned to us; u and v go from 0 to 1. */
function facesOf(at: At, wide: number, high: number): OnFace[] {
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

const round = (on: OnFace, r: number, from = 0, to = 360) =>
  line(
    Array.from({ length: 25 }, (_, i) => {
      const t = ((from + ((to - from) * i) / 24) * Math.PI) / 180;
      return on(0.5 + Math.cos(t) * r, 0.5 + Math.sin(t) * r);
    }),
  );

/** Arrow heads that point at the middle, or away from it. */
function poleSign(on: OnFace, isIn: boolean, isTop: boolean) {
  const [tip, tail] = isIn ? [0.42, 0.2] : [0.15, 0.37];
  const one = (turn: (a: number, b: number) => Point) =>
    `${line([turn(tail, 0.35), turn(tip, 0.5), turn(tail, 0.65)])}Z`;
  const all = [one((a, b) => on(a, b)), one((a, b) => on(1 - a, b))];
  if (isTop)
    all.push(
      one((a, b) => on(b, a)),
      one((a, b) => on(b, 1 - a)),
    );
  return all.join("");
}

// ---- pieces -------------------------------------------------------------

const ground = (rows: readonly string[]): IsoItem[] =>
  rows.flatMap((row, y) =>
    [...row].map((h, x) => ({
      id: `cell ${x} ${y}`,
      box: cellBox(x, y, -BASE, Number(h)),
      color: h === "0" ? "var(--board-fill-2)" : "var(--board-clue-bg)",
    })),
  );

const flag = (x: number, y: number, z: number): IsoItem => ({
  id: "flag",
  box: {
    x0: x + 0.06,
    x1: x + 0.18,
    y0: y + 0.06,
    y1: y + 0.18,
    z0: z,
    z1: z + 1.45,
  },
  deco: (at) => {
    const foot = at(0.06, 0.06, 0);
    const tip = at(0.06, 0.06, 1.45);
    return (
      <g transform={`translate(${xy(tip)})`}>
        <path class="forces-pole" d={`M0 ${(foot.y - tip.y).toFixed(1)}V0`} />
        <path
          class="forces-cloth"
          d="M0 0C6 -3 11 -2 15 0S23 3 28 0V16C23 19 19 18 15 16S6 13 0 16Z"
        />
      </g>
    );
  },
});

type Extra = "magnet" | "wings";

const walker = (x: number, y: number, z: number, extra?: Extra): IsoItem => ({
  id: "walker",
  box: cellBox(x, y, z, z + 0.9, 0.23),
  deco: (at) => {
    const r = UNIT * 0.27;
    const flat = roundness(at);
    const low = r * 0.78 * flat;
    return (
      <g transform={`translate(${xy(at(0.27, 0.27, 0))})`}>
        {extra !== "wings" && (
          <ellipse rx={r * 1.1} ry={r * 0.88 * flat} class="forces-shade" />
        )}
        {extra === "wings" &&
          [-1, 1].map((side) => (
            <path
              key={side}
              class="forces-wing"
              transform={`scale(${side} 1)`}
              d="M12 -11C15 -24 25 -31 37 -29C39 -28 39 -26 37 -24C39 -22 37 -19 33 -18.5C34 -15.5 30 -13 26 -13.5C24 -10 17 -8 12 -11Z"
            />
          ))}
        <path
          class="forces-walker"
          d={`M${-r} -2v${-r}a${r} ${r} 0 0 1 ${2 * r} 0v${r}a${r} ${low} 0 0 1 ${-2 * r} 0z`}
        />
        <path
          class="forces-scarf"
          d={`M${-r} -9.5a${r} ${low} 0 0 0 ${2 * r} 0v4.5a${r} ${low} 0 0 1 ${-2 * r} 0z`}
        />
        {[-4.2, 4.2].map((ex) => (
          <g key={ex} transform={`translate(${ex} ${-r * 1.1})`}>
            <ellipse class="forces-eye" rx={3.2} ry={3.7} />
            <circle class="forces-pupil" cy={0.4} r={2} />
          </g>
        ))}
        {extra === "magnet" && (
          <g transform={`translate(${r + 5} ${-r + 1}) rotate(12)`}>
            <path class="forces-shoe is-edge" d="M-6 -8V0A6 6 0 0 0 6 0V-8" />
            <path class="forces-shoe" d="M-6 -8V0A6 6 0 0 0 6 0V-8" />
            <path class="forces-shoe is-tip" d="M-6 -8V-5M6 -8V-5" />
          </g>
        )}
      </g>
    );
  },
});

const planks = (top: OnFace) => {
  const [a, b] = [0.15, 0.85];
  return `${line([top(a, a), top(b, a), top(b, b), top(a, b)])}Z${line([top(a, b), top(b, a)])}`;
};

const crate = (
  x: number,
  y: number,
  z: number,
  { bubble = false } = {},
): IsoItem => ({
  id: "crate",
  box: cellBox(x, y, z, z + 1, 0.05),
  color: WOOD,
  deco: (at) => {
    const top = facesOf(at, 0.9, 1)[2] as OnFace;
    const c = at(0.45, 0.45, 0.5);
    return (
      <>
        <path class="forces-planks" d={planks(top)} />
        {bubble && (
          <g transform={`translate(${xy(c)})`}>
            <circle class="forces-bubble" r={45} />
            <path class="forces-gleam" d="M-35 -13A37 37 0 0 1 -13 -35" />
            <path class="forces-gleam" d="M-5 -37.5A37 37 0 0 1 0 -38" />
            <path class="forces-gleam is-low" d="M36 12A38 38 0 0 1 17 34" />
          </g>
        )}
      </>
    );
  },
});

/** Where something hangs over the floor. */
const spot = (x: number, y: number, z: number): IsoItem => ({
  id: "spot",
  box: cellBox(x, y, z, z),
  deco: (at) => {
    const p = at(0.5, 0.5, 0);
    const r = 0.44 * UNIT;
    return (
      <ellipse
        class="forces-spot"
        cx={p.x}
        cy={p.y}
        rx={r}
        ry={r * roundness(at)}
      />
    );
  },
});

const POLE = {
  in: "var(--board-key-3)",
  out: "var(--board-key-2)",
} as const;
type Pole = keyof typeof POLE;

const metal = (x: number, y: number, z: number, pole: Pole): IsoItem => ({
  id: `metal ${pole}`,
  box: cellBox(x, y, z, z + 1, 0.05),
  color: `color-mix(in oklab, ${POLE[pole]} 78%, var(--board-cell))`,
  deco: (at) =>
    facesOf(at, 0.9, 1).map((on, i) => (
      <g key={i}>
        <path
          class="forces-rim"
          d={`${line([on(0.08, 0.08), on(0.92, 0.08), on(0.92, 0.92), on(0.08, 0.92)])}Z`}
        />
        <path class="forces-sign" d={poleSign(on, pole === "in", i === 2)} />
      </g>
    )),
});

/** An arrow head in the air of a cell: this way the block would fly. */
const way = (
  x: number,
  y: number,
  z: number,
  [dx, dy]: readonly [number, number],
  pole: Pole,
): IsoItem => ({
  id: `way ${x} ${y}`,
  box: cellBox(x, y, z + 0.4, z + 0.5),
  deco: (at) => (
    <g class="forces-way" style={{ stroke: ink(POLE[pole], 18) }}>
      {[-0.22, 0.12].map((off) => {
        const p = (along: number, side: number) =>
          at(
            0.5 + dx * (off + along) - dy * side,
            0.5 + dy * (off + along) + dx * side,
            0,
          );
        return (
          <path
            key={off}
            d={line([p(-0.06, -0.2), p(0.14, 0), p(-0.06, 0.2)])}
          />
        );
      })}
    </g>
  ),
});

const Ball = ({ p }: { p: Point }) => (
  <g transform={`translate(${xy(p)})`}>
    <circle class="forces-ball" r={13} />
    <path class="forces-ball__seam" d="M-12.4 -4C-5 2 5 2 12.4 -4" />
    <path class="forces-gleam" d="M-8 -5.5A9.8 9.8 0 0 1 -2.5 -9.4" />
  </g>
);

const ball = (x: number, y: number, z: number): IsoItem => ({
  id: "ball",
  box: cellBox(x, y, z, z + 0.6, 0.25),
  deco: (at) => {
    const foot = at(0.25, 0.25, 0);
    return (
      <>
        <ellipse
          class="forces-shade"
          cx={foot.x}
          cy={foot.y}
          rx={13}
          ry={13 * roundness(at)}
        />
        <Ball p={at(0.25, 0.25, 0.3)} />
      </>
    );
  },
});

/** The way it is thrown, on the floor beside it. */
const thrown = (x: number, y: number, z: number): IsoItem => ({
  id: "thrown",
  box: cellBox(x, y, z, z + 0.01),
  deco: (at) => (
    <path
      class="forces-thrown"
      d={
        line([at(0.86, 0.5, 0), at(1.42, 0.5, 0)]) +
        line([at(1.24, 0.3, 0), at(1.44, 0.5, 0), at(1.24, 0.7, 0)])
      }
    />
  ),
});

const spring = (
  x: number,
  y: number,
  z: number,
  [dx, dy]: readonly [number, number],
): IsoItem => ({
  id: "spring",
  box: cellBox(x, y, z, z + 0.62, 0.14),
  deco: (at) => {
    const flat = roundness(at);
    const ring = (r: number, h: number, name: string) => {
      const p = at(0.36, 0.36, h);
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
    const p = (along: number, side: number) =>
      at(0.36 + dx * along - dy * side, 0.36 + dy * along + dx * side, 0.62);
    return (
      <>
        {ring(0.32, 0.03, "forces-plate")}
        {[0.14, 0.26, 0.38, 0.5].map((h) => ring(0.2, h, "forces-coil"))}
        {ring(0.34, 0.55, "forces-plate is-edge")}
        {ring(0.34, 0.62, "forces-plate")}
        <path
          class="forces-arrow"
          d={
            line([p(-0.2, 0), p(0.18, 0)]) +
            line([p(0.02, -0.17), p(0.2, 0), p(0.02, 0.17)])
          }
        />
      </>
    );
  },
});

const basket = (x: number, y: number, z: number, isFull: boolean): IsoItem => ({
  id: "basket",
  box: cellBox(x, y, z, z + 0.7, 0.1),
  deco: (at) => {
    const flat = roundness(at);
    const [top, low] = [at(0.4, 0.4, 0.7), at(0.4, 0.4, 0)];
    const [R, r] = [0.38 * UNIT, 0.27 * UNIT];
    const mid = (f: number) => ({
      y: top.y + (low.y - top.y) * f,
      r: R + (r - R) * f,
    });
    return (
      <>
        <ellipse
          class="forces-basket is-in"
          cx={top.x}
          cy={top.y}
          rx={R}
          ry={R * flat}
        />
        {isFull && <Ball p={{ x: top.x, y: top.y - 2 }} />}
        <path
          class="forces-basket"
          d={`M${top.x - R} ${top.y}L${low.x - r} ${low.y}A${r} ${r * flat} 0 0 0 ${low.x + r} ${low.y}L${top.x + R} ${top.y}A${R} ${R * flat} 0 0 1 ${top.x - R} ${top.y}Z`}
        />
        {[0.33, 0.68].map((f) => {
          const m = mid(f);
          return (
            <path
              key={f}
              class="forces-weave"
              d={`M${top.x - m.r} ${m.y}A${m.r} ${m.r * flat} 0 0 0 ${top.x + m.r} ${m.y}`}
            />
          );
        })}
      </>
    );
  },
});

const fan = (x: number, y: number, z: number): IsoItem => ({
  id: "fan",
  box: cellBox(x, y, z, z + 0.16, 0.06),
  color: "color-mix(in oklab, var(--board-ink) 34%, var(--board-cell))",
  deco: (at) => {
    const on: OnFace = (u, v) => at(u * 0.88, v * 0.88, 0.16);
    return (
      <>
        <path class="forces-fan" d={`${round(on, 0.44)}Z`} />
        {[0, 1, 2, 3].map((i) => {
          const p = (a: number, r: number) => {
            const t = ((a + i * 90) * Math.PI) / 180;
            return on(0.5 + Math.cos(t) * r, 0.5 + Math.sin(t) * r);
          };
          return (
            <path
              key={i}
              class="forces-blade"
              d={`M${xy(p(0, 0.05))}Q${xy(p(-10, 0.3))} ${xy(p(12, 0.4))}Q${xy(p(52, 0.42))} ${xy(p(60, 0.3))}Q${xy(p(48, 0.14))} ${xy(p(0, 0.05))}Z`}
            />
          );
        })}
      </>
    );
  },
});

/** The air over a fan, as high as it lifts. */
const air = (x: number, y: number, z0: number, z1: number): IsoItem => ({
  id: "air",
  box: cellBox(x, y, z0 + 0.16, z1, 0.08),
  deco: (at) => {
    const high = z1 - z0 - 0.16;
    const r = 0.42 * UNIT;
    const flat = r * roundness(at);
    const [low, top] = [at(0.42, 0.42, 0), at(0.42, 0.42, high)];
    return (
      <>
        <path
          class="forces-air"
          d={`M${low.x - r} ${low.y}V${top.y}A${r} ${flat} 0 0 1 ${top.x + r} ${top.y}V${low.y}A${r} ${flat} 0 0 1 ${low.x - r} ${low.y}Z`}
        />
        <ellipse
          class="forces-air is-top"
          cx={top.x}
          cy={top.y}
          rx={r}
          ry={flat}
        />
        {[0.2, 0.46, 0.72].map((f) => {
          const p = at(0.42, 0.42, high * f);
          return (
            <path
              key={f}
              class="forces-gust"
              transform={`translate(${xy(p)})`}
              d="M-11 5Q0 -9 11 5M-11 13Q0 -1 11 13"
            />
          );
        })}
      </>
    );
  },
});

/** The crate as it stood before its last push: it goes back there. */
const memory = (x: number, y: number, z: number): IsoItem => ({
  id: "memory",
  // Flat, so that somebody can stand in it.
  box: cellBox(x, y, z, z + 0.01, 0.05),
  deco: (at) => {
    const faces = facesOf(at, 0.9, 1);
    return (
      <>
        {faces.map((on, i) => (
          <path
            key={i}
            class={`forces-memory is-${i}`}
            d={`${line([on(0, 0), on(1, 0), on(1, 1), on(0, 1)])}Z`}
          />
        ))}
        <path class="forces-planks is-memory" d={planks(faces[2] as OnFace)} />
      </>
    );
  },
});

/** From the middle of the crate to the middle of its old place. */
function WayBack({ from, to }: { from: Point; to: Point }) {
  const bend = { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) + 4 };
  const [dx, dy] = [to.x - bend.x, to.y - bend.y];
  const far = Math.hypot(dx, dy) || 1;
  const [ux, uy] = [dx / far, dy / far];
  const p = (along: number, side: number): Point => ({
    x: to.x + ux * along - uy * side,
    y: to.y + uy * along + ux * side,
  });
  const way = `M${xy(from)}Q${xy(bend)} ${xy(p(-8, 0))}`;
  const head = `${line([p(-9, -7), p(4, 0), p(-9, 7)])}Z`;
  return (
    <>
      <path class="forces-return is-edge" d={way + head} />
      <path class="forces-return" d={way} />
      <path class="forces-return is-head" d={head} />
    </>
  );
}

const LIFT = "var(--board-key-4)";
const diamond = (on: OnFace, r: number) =>
  `${line([on(0.5 - r, 0.5), on(0.5, 0.5 - r), on(0.5 + r, 0.5), on(0.5, 0.5 + r)])}Z`;

/** A round button; it goes down under a weight. */
const plate = (x: number, y: number, z: number, isDown: boolean): IsoItem => ({
  id: "plate",
  box: cellBox(x, y, z, z + 0.08, 0.04),
  color: "color-mix(in oklab, var(--board-ink) 22%, var(--board-cell))",
  deco: (at) => {
    const high = isDown ? 0.1 : 0.26;
    const on = (h: number): OnFace =>
      upright((u, v) => at(u * 0.92, v * 0.92, h));
    const [low, top] = [at(0.46, 0.46, 0.08), at(0.46, 0.46, high)];
    const r = 0.36 * UNIT;
    const flat = r * roundness(at);
    return (
      <>
        <path
          class="forces-button is-side"
          d={`M${top.x - r} ${top.y}L${low.x - r} ${low.y}A${r} ${flat} 0 0 0 ${low.x + r} ${low.y}L${top.x + r} ${top.y}Z`}
        />
        <ellipse class="forces-button" cx={top.x} cy={top.y} rx={r} ry={flat} />
        <path class="forces-diamond" d={diamond(on(high), 0.24)} />
      </>
    );
  },
});

/** A platform; `up`: how many steps it stands over its floor. */
const lift = (x: number, y: number, z: number, up: number): IsoItem[] => {
  const slab: IsoItem = {
    id: "lift",
    box: cellBox(x, y, z + Math.max(0, up - 0.2), z + Math.max(0.2, up), 0.02),
    color: LIFT,
    deco: (at) => {
      const on: OnFace = (u, v) => at(u * 0.96, v * 0.96, 0.2);
      return <path class="forces-diamond" d={diamond(on, 0.3)} />;
    },
  };
  if (up === 0) return [slab];
  return [
    {
      id: "shaft",
      box: cellBox(x, y, z, z + up - 0.2, 0.24),
      color: `color-mix(in oklab, ${LIFT} 45%, var(--board-cell))`,
    },
    slab,
  ];
};

// ---- ways through the air -----------------------------------------------

const on = (view: View, [x, y, z]: Vec) => project(view, x, y, z);

/** One bounce, as high as `peak`. */
function arc(view: View, a: Vec, b: Vec, peak: number) {
  const k = peak - (a[2] + b[2]) / 2;
  return line(
    Array.from({ length: 21 }, (_, i) => {
      const t = i / 20;
      const [x, y, z] = a.map((v, n) => v + ((b[n] as number) - v) * t);
      return on(view, [
        x as number,
        y as number,
        (z as number) + 4 * k * t * (1 - t),
      ]);
    }),
  );
}

/** The end of a way: an arrow head along its last bit. */
function Head({ from, to }: { from: Point; to: Point }) {
  const turn = (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
  return (
    <path
      class="forces-head"
      transform={`translate(${xy(to)}) rotate(${turn.toFixed(0)})`}
      d="M-9 -7L0 0L-9 7"
    />
  );
}

// ---- the six scenes -----------------------------------------------------

type Frame = {
  items: IsoItem[];
  over?: (view: View) => ComponentChildren;
};
type Scene = { w: number; h: number; top: number; frames: Frame[] };

const PULL = ground(["0000", "0000", "0020", "0000"]);
const RIDE = ground(["0020", "0000", "0000"]);
const HOP = ground(["0002", "0000", "0000"]);
const FLY = ground(["1000", "1001", "1000"]);
const BACK = ground(["0200", "1100", "0000"]);
const RISE = ground(["3200", "2000", "0000", "0000"]);

const BOUNCES: [Vec, Vec, number][] = [
  [[0.5, 1.5, 0.3], [1.5, 1.5, 0.3], 3],
  [[1.5, 1.5, 0.3], [2.5, 1.5, 0.3], 2],
  [[2.5, 1.5, 0.3], [3.5, 1.5, 0.8], 1.4],
  [[3.5, 1.5, 0.8], [3.5, 0.5, 2.9], 3.6],
];
const GLIDE: Vec[] = [
  [0.5, 1.5, 4.1],
  [1.5, 1.5, 3.1],
  [2.5, 1.5, 2.1],
  [3.38, 1.5, 1.22],
];

const SCENES: Scene[] = [
  {
    w: 4,
    h: 4,
    top: 3.5,
    frames: [
      {
        items: [
          ...PULL,
          flag(2, 2, 2),
          walker(3, 3, 0, "magnet"),
          metal(0, 3, 0, "in"),
          way(1, 3, 0, [1, 0], "in"),
          way(2, 3, 0, [1, 0], "in"),
          metal(3, 2, 0, "out"),
          way(3, 1, 0, [0, -1], "out"),
          way(3, 0, 0, [0, -1], "out"),
        ],
      },
      {
        items: [
          ...PULL,
          flag(2, 2, 2),
          walker(3, 3, 0, "magnet"),
          metal(2, 3, 0, "in"),
          metal(3, 2, 0, "out"),
          way(3, 1, 0, [0, -1], "out"),
          way(3, 0, 0, [0, -1], "out"),
        ],
      },
      {
        items: [
          ...PULL,
          flag(2, 2, 2),
          walker(3, 3, 0, "magnet"),
          metal(2, 3, 0, "in"),
          metal(3, 0, 0, "out"),
        ],
      },
    ],
  },
  {
    w: 4,
    h: 3,
    top: 3.5,
    frames: [
      { items: [...RIDE, flag(2, 0, 2), crate(2, 1, 0), walker(2, 1, 1)] },
      {
        items: [
          ...RIDE,
          flag(2, 0, 2),
          spot(2, 1, 0),
          crate(2, 1, 1, { bubble: true }),
          walker(2, 1, 2),
        ],
      },
    ],
  },
  {
    w: 4,
    h: 3,
    top: 3.6,
    frames: [
      {
        items: [
          ...HOP,
          ball(0, 1, 0),
          thrown(0, 1, 0),
          spring(3, 1, 0, [0, -1]),
          basket(3, 0, 2, false),
        ],
      },
      {
        items: [...HOP, spring(3, 1, 0, [0, -1]), basket(3, 0, 2, true)],
        over: (view) => (
          <path
            class="forces-arc"
            d={BOUNCES.map(([a, b, peak]) => arc(view, a, b, peak)).join("")}
          />
        ),
      },
    ],
  },
  {
    w: 4,
    h: 3,
    top: 5,
    frames: [
      {
        items: [
          ...FLY,
          fan(0, 1, 1),
          air(0, 1, 1, 4),
          walker(0, 2, 1),
          flag(3, 1, 1),
        ],
      },
      {
        items: [
          ...FLY,
          fan(0, 1, 1),
          air(0, 1, 1, 4),
          walker(0, 1, 4, "wings"),
          flag(3, 1, 1),
        ],
        over: (view) => {
          const points = GLIDE.map((p) => on(view, p));
          const [from, to] = points.slice(-2) as [Point, Point];
          return (
            <>
              <path class="forces-glide" d={line(points)} />
              <Head from={from} to={to} />
            </>
          );
        },
      },
      {
        items: [
          ...FLY,
          fan(0, 1, 1),
          air(0, 1, 1, 4),
          walker(3, 1, 1),
          flag(3, 1, 1),
        ],
      },
    ],
  },
  {
    w: 4,
    h: 3,
    top: 3.5,
    frames: [
      {
        items: [...BACK, flag(1, 0, 2), crate(1, 1, 1), walker(0, 1, 1)],
      },
      {
        items: [
          ...BACK,
          flag(1, 0, 2),
          memory(1, 1, 1),
          crate(2, 1, 0),
          walker(1, 1, 1),
        ],
      },
      {
        items: [
          ...BACK,
          flag(1, 0, 2),
          memory(1, 1, 1),
          crate(2, 1, 0),
          walker(2, 1, 1),
        ],
        over: (view) => (
          <WayBack
            from={on(view, [2.5, 1.5, 0.5])}
            to={on(view, [1.5, 1.5, 1.5])}
          />
        ),
      },
      {
        items: [...BACK, flag(1, 0, 2), crate(1, 1, 1), walker(1, 1, 2)],
      },
    ],
  },
  {
    w: 4,
    h: 4,
    top: 3.5,
    frames: [
      {
        items: [
          ...RISE,
          flag(0, 1, 2),
          plate(3, 0, 0, false),
          ...lift(1, 1, 0, 0),
          crate(3, 1, 0),
          walker(3, 2, 0),
        ],
      },
      {
        items: [
          ...RISE,
          flag(0, 1, 2),
          plate(3, 0, 0, true),
          ...lift(1, 1, 0, 1),
          crate(3, 0, 0.05),
          walker(3, 1, 0),
        ],
      },
    ],
  },
];

function One({ scene, n }: { scene: Scene; n: number }) {
  const [at, setAt] = useState(0);
  const { items, over } = scene.frames[at] as Frame;
  return (
    <div class="forces__one">
      <h4>{n}</h4>
      <IsoBoard
        w={scene.w}
        h={scene.h}
        top={scene.top}
        items={items}
        over={over}
        name={`${n}`}
        review
      >
        <div class="forces__frames">
          {scene.frames.map((_, i) => (
            <button
              key={i}
              type="button"
              aria-pressed={at === i}
              onClick={() => setAt(i)}
            >
              {"ABCD"[i]}
            </button>
          ))}
        </div>
      </IsoBoard>
    </div>
  );
}

// ---- one room to play in ------------------------------------------------

// A made-up game that tries out RoomBoard before the first type is built on
// it: a tap sends the crate flying to the other end of its row, with whoever
// stands on it, and there it drops. The hole at the back is a dead end.

const HALL_GROUND = ["300020", "100002", "000000"];
const HALL = parseRoom(
  {
    ground: HALL_GROUND,
    items: ["F.....", "B.....", ".S...."],
  },
  { B: [1, 1] },
) as Room;
const HOME = HALL.items.indexOf("B");
const AWAY = HOME + 4;

type Hall = { at: number; crate: number };
const heightIn = ({ crate }: Hall, cell: number) =>
  topOf(HALL, [{ cell: crate, z: HALL.ground[crate] ?? 0 }], cell);

const hall: RoomGame<Hall> = {
  start: { at: HALL.start, crate: HOME },
  key: (s) => `${s.at} ${s.crate}`,
  moves: (s) => {
    const all: Move<Hall>[] = DIRS.flatMap((letter) => {
      const to = beside(HALL, s.at, letter);
      return to >= 0 && canWalk(heightIn(s, s.at), heightIn(s, to))
        ? [{ letter, state: { ...s, at: to }, isUse: false }]
        : [];
    });
    const crate = s.crate === HOME ? AWAY : HOME;
    if (s.at !== crate) {
      const at = s.at === s.crate ? crate : s.at;
      all.push({ letter: "1", state: { at, crate }, isUse: true });
    }
    return all;
  },
  isWon: (s) => s.at === HALL.flag,
};

/** Level at the height of the ledge; up to it first, or down from it last. */
const flight = (to: number): Spot[] =>
  to === AWAY
    ? [
        { x: -4, y: 0, z: 1 },
        { x: 0, y: 0, z: 1 },
      ]
    : [
        { x: 4, y: 0, z: -1 },
        { x: 4, y: 0, z: 0 },
      ];

function Try() {
  const [keys, setKeys] = useState({ undo: 0, reset: 0, hint: 0 });
  const [canUndo, setCanUndo] = useState(false);
  const press = (key: keyof typeof keys) => () =>
    setKeys((k) => ({ ...k, [key]: k[key] + 1 }));
  const at = (cell: number) =>
    [cell % HALL.w, Math.floor(cell / HALL.w)] as const;
  return (
    <div class="forces__one">
      <h4>7</h4>
      <RoomBoard
        play={
          {
            mode: "play",
            submission: null,
            revealed: false,
            onSubmit: () => ({ ok: true }),
            onCanUndo: setCanUndo,
            resetKey: keys.reset,
            undoKey: keys.undo,
            hintKey: keys.hint,
          } as unknown as ViewProps
        }
        game={hall}
        w={HALL.w}
        h={HALL.h}
        top={4.5}
        name="7"
        say={(look) => look.moves.slice(-1)}
        cellOf={(s, id) =>
          id === "crate"
            ? s.crate
            : HALL.ground.findIndex((_, i) => id === `cell ${at(i).join(" ")}`)
        }
        under={(s) =>
          s.at === s.crate ? "crate" : `cell ${at(s.at).join(" ")}`
        }
        letterOfTap={(s, id) =>
          id === "crate" && !DIRS.some((d) => beside(HALL, s.at, d) === s.crate)
            ? "1"
            : undefined
        }
        letterOfKey={(_, e) => (e.key === "1" ? "1" : undefined)}
        items={({ state, moves }) => {
          const via = moves.endsWith("1") ? flight(state.crate) : undefined;
          const isRider = state.at === state.crate;
          return [
            ...ground(HALL_GROUND),
            flag(...at(HALL.flag), 3),
            {
              ...crate(...at(state.crate), HALL.ground[state.crate] ?? 0),
              room: 0.05,
              via,
            },
            {
              ...walker(...at(state.at), heightIn(state, state.at)),
              room: 0.23,
              ghost: true,
              via: isRider ? via : undefined,
            },
          ];
        }}
      >
        <div class="forces__frames">
          <button
            type="button"
            disabled={!canUndo}
            aria-label="Undo"
            onClick={press("undo")}
          >
            <Icon name="undo" />
          </button>
          <button type="button" aria-label="Reset" onClick={press("reset")}>
            <Icon name="reset" />
          </button>
          <button type="button" aria-label="Hint" onClick={press("hint")}>
            <Icon name="bulb" />
          </button>
        </div>
      </RoomBoard>
    </div>
  );
}

export const ForcesSpecimen = () => (
  <div class="forces">
    {SCENES.map((scene, i) => (
      <One key={i} scene={scene} n={i + 1} />
    ))}
    <Try />
  </div>
);
