import type { ComponentChildren } from "preact";
import { useId, useLayoutEffect, useRef } from "preact/hooks";
import { BASE, cellBox, type Dir, UNIT } from "../../core/iso.ts";
import { BOX_INSET } from "../../core/room.ts";
import { prefersStill } from "../help/script.ts";
import { facesOf, line, type OnFace, xy } from "./faces.ts";
import { type At, type IsoItem, roundness } from "./IsoPicture";
import { DELTA } from "./steps";
import "./room-pieces.css";

// What stands in a room of blocks, drawn once for every type that has one: the
// blocks, the crate with its planks, the flag in a corner of its cell and the
// round walker.

const CRATE = "color-mix(in oklab, var(--board-sym-a) 62%, var(--board-cell))";

/** The walker's half width and the room beside it, in cells. */
const R = 0.27;
const ROOM = 0.5 - R;
/** The pole stands clear of the walker, so the two never run into each other. */
const POLE = { from: 0.06, to: 0.18 };
const POLE_HIGH = 1.45;

const n = (v: number) => v.toFixed(1);

/**
 * A refused step: the walker leans that way and comes back. `since`: when that
 * was, if others move at the same time.
 */
export type Bump = { dir: Dir; n: number; since?: number | undefined };

const EASE = "cubic-bezier(0.23, 1, 0.32, 1)";

type Wear = {
  /** The way it looks. */
  dir: Dir;
  bump?: Bump | null;
  /** What it carries, drawn around the middle of its foot. */
  behind?: ComponentChildren;
  beside?: ComponentChildren;
  /** In the air: no shade under its foot. */
  isAloft?: boolean;
  /** In water: it lies lower, and what is under the surface is not seen. */
  isAfloat?: boolean;
};

/** The frame and the plank of a crate, on its top. */
export function Planks({ at }: { at: At }) {
  const wide = 1 - 2 * BOX_INSET;
  const p = (x: number, y: number) => {
    const q = at(x * wide, y * wide, 1);
    return `${n(q.x)} ${n(q.y)}`;
  };
  const [a, b] = [0.15, 0.85];
  return (
    <path
      class="room-planks"
      d={`M${p(a, a)}L${p(b, a)}L${p(b, b)}L${p(a, b)}ZM${p(a, b)}L${p(b, a)}`}
    />
  );
}

/** The line of the water round a crate that floats, where it is in sight. */
export function Waterline({ at }: { at: At }) {
  const [a, b] = [-0.06, 1.06 - 2 * BOX_INSET];
  const [, ...front] = [
    at(a, a, 0),
    at(a, b, 0),
    at(b, a, 0),
    at(b, b, 0),
  ].sort((p, q) => p.y - q.y);
  return <path class="room-ring" d={line(front.sort((p, q) => p.x - q.x))} />;
}

/** The top turned by quarters until what is written on it can be read. */
function readable(on: OnFace): OnFace {
  const ways: OnFace[] = [
    on,
    (u, v) => on(1 - v, u),
    (u, v) => on(1 - u, 1 - v),
    (u, v) => on(v, 1 - u),
  ];
  // How far its lines run to the right, and how far its height goes up.
  const ease = (way: OnFace) => {
    const o = way(0, 0);
    return way(1, 0).x - o.x + (o.y - way(0, 1).y);
  };
  return ways.reduce((a, b) => (ease(b) > ease(a) + 0.01 ? b : a));
}

/**
 * What is printed on every side of a crate, and on its top as well (`hasTop`):
 * `sign` draws it on a square of 100 by 100.
 */
export function printed(
  at: At,
  hasTop: boolean,
  sign: () => ComponentChildren,
): ComponentChildren {
  const [left, right, top] = facesOf(at, 1 - 2 * BOX_INSET, 1) as [
    OnFace,
    OnFace,
    OnFace,
  ];
  const faces = hasTop ? [left, right, readable(top)] : [left, right];
  return faces.map((on, i) => {
    const [o, u, v] = [on(0, 1), on(1, 1), on(0, 0)];
    const flat = [u.x - o.x, u.y - o.y, v.x - o.x, v.y - o.y]
      .map((d) => (d / 100).toFixed(4))
      .join(" ");
    return (
      <g key={i} transform={`matrix(${flat} ${xy(o)})`}>
        {sign()}
      </g>
    );
  });
}

/** Flat on the top of a crate: a tap there pushes it this way. */
export function PushArrow({ at, dir }: { at: At; dir: Dir }) {
  const [dx, dy] = DELTA[dir];
  const mid = 0.5 - BOX_INSET;
  // Along the way, and across it.
  const points = [
    [-0.3, -0.08],
    [0.02, -0.08],
    [0.02, -0.24],
    [0.33, 0],
    [0.02, 0.24],
    [0.02, 0.08],
    [-0.3, 0.08],
  ] as const;
  const d = line(
    points.map(([a, b]) => at(mid + dx * a - dy * b, mid + dy * a + dx * b, 1)),
  );
  return <path class="room-push" d={`${d}Z`} />;
}

function Flag({ at, high: tall }: { at: At; high: number }) {
  const mid = (POLE.to - POLE.from) / 2;
  const foot = at(mid, mid, 0);
  const tip = at(mid, mid, tall);
  const high = foot.y - tip.y;
  return (
    <g class="room-flag" transform={`translate(${n(tip.x)} ${n(tip.y)})`}>
      <path class="room-flag__pole" d={`M0 ${n(high)}V0`} />
      <path
        class="room-flag__cloth"
        d="M0 0C6 -3 11 -2 15 0S23 3 28 0V16C23 19 19 18 15 16S6 13 0 16Z"
      />
    </g>
  );
}

/** A cut stone, 22 wide and 20 high, round 0,0. */
const Stone = () => (
  <>
    <path class="room-gem__stone" d="M-11 -4L-6 -10H6L11 -4L0 10Z" />
    <path class="room-gem__light" d="M-11 -4L-6 -10H0L-4 -4L0 10Z" />
    <path class="room-gem__edge" d="M-11 -4H11M-4 -4L0 10L4 -4L0 -10Z" />
  </>
);

/** A place for each gem of the board, filled from the left as they are taken. */
export const GemPlaces = (props: {
  taken: number;
  total: number;
  label: string;
  /** Until the walker is where it takes the last one (ms). */
  wait?: number;
}) => (
  <div
    class="room-gems"
    role="img"
    aria-label={props.label}
    style={{ "--wait": `${Math.round(props.wait ?? 0)}ms` }}
  >
    {Array.from({ length: props.total }, (_, i) => (
      <svg key={i} viewBox="-12.5 -11.5 25 23" aria-hidden="true">
        <path class="room-gems__place" d="M-11 -4L-6 -10H6L11 -4L0 10Z" />
        <g class={i < props.taken ? "room-gems__gem is-on" : "room-gems__gem"}>
          <Stone />
        </g>
      </svg>
    ))}
  </div>
);

/** A cut stone over the middle of its cell. */
function Gem({ at }: { at: At }) {
  const foot = at(0.25, 0.25, 0);
  const tip = at(0.25, 0.25, 0.45);
  return (
    <g class="room-gem">
      <ellipse
        class="room-gem__shade"
        cx={foot.x}
        cy={foot.y}
        rx={9}
        ry={9 * roundness(at)}
      />
      <g transform={`translate(${n(tip.x)} ${n(tip.y)})`}>
        <Stone />
      </g>
    </g>
  );
}

/** Lit from the left, as the blocks are: a round body, a scarf, a white shine. */
function Walker(props: Wear & { at: At }) {
  const { at, dir, bump, behind, beside, isAloft, isAfloat } = props;
  const skin = useId();
  const wool = useId();
  const line = useId();
  const p = at(R, R, 0);
  const toward = (d: Dir, by: number) => {
    const q = at(R + DELTA[d][0] * by, R + DELTA[d][1] * by, 0);
    return { x: q.x - p.x, y: q.y - p.y };
  };
  const look = toward(dir, 0.11);
  const lean = bump ? toward(bump.dir, 0.14) : { x: 0, y: 0 };
  const since = bump?.since;
  const body = useRef<SVGGElement>(null);
  // As the class `is-on` does, which starts again each time that others change
  // the order in which the pieces are drawn.
  useLayoutEffect(() => {
    if (since === undefined || prefersStill()) return;
    const by = `translate(${lean.x}px, ${lean.y}px)`;
    const run = body.current?.animate(
      [{ easing: EASE }, { transform: by, offset: 0.4, easing: EASE }, {}],
      { duration: 160 },
    );
    if (run) run.currentTime = performance.now() - since;
  }, [since]); // eslint-disable-line
  const r = R * UNIT;
  /** How far its round foot and the scarf bend down. */
  const flat = roundness(at);
  const low = r * 0.78 * flat;
  return (
    <g transform={`translate(${n(p.x)} ${n(p.y)})`}>
      <g
        key={bump?.n ?? 0}
        ref={body}
        class={bump && since === undefined ? "room-nudge is-on" : "room-nudge"}
        style={{ "--nx": `${n(lean.x)}px`, "--ny": `${n(lean.y)}px` }}
      >
        <defs>
          <linearGradient id={skin} class="room-skin">
            <stop offset="0" class="room-lit" />
            <stop offset="0.45" class="room-tone" />
            <stop offset="1" class="room-dark" />
          </linearGradient>
          <linearGradient id={wool} class="room-wool">
            <stop offset="0" class="room-lit" />
            <stop offset="0.45" class="room-tone" />
            <stop offset="1" class="room-dark" />
          </linearGradient>
        </defs>
        {!isAloft && !isAfloat && (
          <>
            <ellipse
              cx={6}
              cy={1}
              rx={r * 1.15}
              ry={r * 0.88 * flat}
              class="room-shade"
            />
            <ellipse
              cx={1.5}
              rx={r * 1.06}
              ry={r * 0.88 * flat}
              class="room-shade"
            />
          </>
        )}
        {behind}
        {isAfloat && (
          <>
            <clipPath id={line}>
              <path
                d={`M-40 -90H40V-2H${r}a${r} ${low} 0 0 1 ${-2 * r} 0H-40z`}
              />
            </clipPath>
            <ellipse class="room-ring" cy={-2} rx={r * 1.35} ry={low * 1.35} />
          </>
        )}
        <g clip-path={isAfloat ? `url(#${line})` : undefined}>
          <g class={isAfloat ? "room-body is-low" : "room-body"}>
            <path
              class="room-walker"
              style={{ fill: `url(#${skin})` }}
              d={`M${-r} -2v${-r}a${r} ${r} 0 0 1 ${2 * r} 0v${r}a${r} ${low} 0 0 1 ${-2 * r} 0z`}
            />
            <path
              class="room-scarf"
              style={{ fill: `url(#${wool})` }}
              d={`M${-r} -9.5a${r} ${low} 0 0 0 ${2 * r} 0v4.5a${r} ${low} 0 0 1 ${-2 * r} 0z`}
            />
            <path
              class="room-shine"
              d={`M${-r + 2.8} ${-r - 4.5}A${r - 2.8} ${r - 2.8} 0 0 1 -3.5 ${-2 * r + 1.3}`}
            />
            <g transform={`translate(${n(look.x)} ${n(look.y - r * 1.1)})`}>
              {[-1, 1].map((side) => (
                <g key={side} transform={`translate(${side * 4.2} 0)`}>
                  <ellipse
                    class="room-cheek"
                    cx={side * 1.2}
                    cy={5}
                    rx={1.9}
                    ry={1.2}
                  />
                  <ellipse class="room-eye" rx={3.2} ry={3.7} />
                  <circle
                    class="room-pupil"
                    cx={look.x * 0.18}
                    cy={look.y * 0.25}
                    r={2}
                  />
                  <path class="room-cross" d="M-2 -2L2 2M2 -2L-2 2" />
                  <path
                    class="room-happy"
                    d="M-2.900 1.500L0 -2.400L2.900 1.500"
                  />
                </g>
              ))}
            </g>
          </g>
        </g>
        {isAfloat && (
          <path
            class="room-ring"
            d={`M${-r * 1.35} -2a${r * 1.35} ${low * 1.35} 0 0 0 ${2.7 * r} 0`}
          />
        )}
        {beside && <g class="room-beside">{beside}</g>}
      </g>
    </g>
  );
}

type Spot = readonly [x: number, y: number, z: number];

/** A column of blocks, in the board's two shades: the floor and what stands up. */
export const blockOn = (id: string, [x, y, z]: Spot): IsoItem => ({
  id,
  box: cellBox(x, y, -BASE, z),
  color: z === 0 ? "var(--board-fill-2)" : "var(--board-clue-bg)",
});

export const crateOn = (id: string, [x, y, z]: Spot): IsoItem => ({
  id,
  box: cellBox(x, y, z, z + 1, BOX_INSET),
  color: CRATE,
  room: BOX_INSET,
  deco: (at) => <Planks at={at} />,
});

/** `high`: of its pole, in steps. */
export const flagOn = ([x, y, z]: Spot, high = POLE_HIGH): IsoItem => ({
  id: "flag",
  box: {
    x0: x + POLE.from,
    x1: x + POLE.to,
    y0: y + POLE.from,
    y1: y + POLE.to,
    z0: z,
    z1: z + high,
  },
  ghost: true,
  deco: (at) => <Flag at={at} high={high} />,
});

export const gemOn = (id: string, [x, y, z]: Spot): IsoItem => ({
  id,
  box: cellBox(x, y, z, z + 0.8, 0.25),
  deco: (at) => <Gem at={at} />,
});

export const walkerOn = ([x, y, z]: Spot, wear: Wear): IsoItem => ({
  id: "walker",
  box: cellBox(x, y, z, z + 0.9, ROOM),
  room: ROOM,
  ghost: true,
  isKept: true,
  deco: (at) => <Walker at={at} {...wear} />,
});

/** How thick the boxes on the sides of a crate are. */
const THIN = 0.03;

/** Where a tap finds the sides of a crate, and not its top: a thin box on each. */
export function sidesOf(id: string, [x, y, z]: Spot): IsoItem[] {
  const all = cellBox(x, y, z, z + 1, BOX_INSET);
  const boxes = [
    { ...all, x0: all.x0 - THIN, x1: all.x0 },
    { ...all, x0: all.x1, x1: all.x1 + THIN },
    { ...all, y0: all.y0 - THIN, y1: all.y0 },
    { ...all, y0: all.y1, y1: all.y1 + THIN },
  ];
  return boxes.map((box, i) => ({ id: `${id} ${i}`, box }));
}
