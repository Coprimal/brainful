import type { ComponentChildren } from "preact";
import { useId } from "preact/hooks";
import { BASE, cellBox, type Dir, UNIT } from "../../core/iso.ts";
import { BOX_INSET } from "../../core/room.ts";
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

/** A refused step: the walker leans that way and comes back. */
export type Bump = { dir: Dir; n: number };

type Wear = {
  /** The way it looks. */
  dir: Dir;
  bump?: Bump | null;
  /** What it carries, drawn around the middle of its foot. */
  behind?: ComponentChildren;
  beside?: ComponentChildren;
  /** In the air: no shade under its foot. */
  isAloft?: boolean;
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

function Flag({ at }: { at: At }) {
  const mid = (POLE.to - POLE.from) / 2;
  const foot = at(mid, mid, 0);
  const tip = at(mid, mid, POLE_HIGH);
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

/** Lit from the left, as the blocks are: a round body, a scarf, a white shine. */
function Walker({ at, dir, bump, behind, beside, isAloft }: Wear & { at: At }) {
  const skin = useId();
  const wool = useId();
  const p = at(R, R, 0);
  const toward = (d: Dir, by: number) => {
    const q = at(R + DELTA[d][0] * by, R + DELTA[d][1] * by, 0);
    return { x: q.x - p.x, y: q.y - p.y };
  };
  const look = toward(dir, 0.11);
  const lean = bump ? toward(bump.dir, 0.14) : { x: 0, y: 0 };
  const r = R * UNIT;
  /** How far its round foot and the scarf bend down. */
  const flat = roundness(at);
  const low = r * 0.78 * flat;
  return (
    <g transform={`translate(${n(p.x)} ${n(p.y)})`}>
      <g
        key={bump?.n ?? 0}
        class={bump ? "room-nudge is-on" : "room-nudge"}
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
        {!isAloft && (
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
            </g>
          ))}
        </g>
        {beside}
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

export const flagOn = ([x, y, z]: Spot): IsoItem => ({
  id: "flag",
  box: {
    x0: x + POLE.from,
    x1: x + POLE.to,
    y0: y + POLE.from,
    y1: y + POLE.to,
    z0: z,
    z1: z + POLE_HIGH,
  },
  ghost: true,
  deco: (at) => <Flag at={at} />,
});

export const walkerOn = ([x, y, z]: Spot, wear: Wear): IsoItem => ({
  id: "walker",
  box: cellBox(x, y, z, z + 0.9, ROOM),
  room: ROOM,
  ghost: true,
  deco: (at) => <Walker at={at} {...wear} />,
});
