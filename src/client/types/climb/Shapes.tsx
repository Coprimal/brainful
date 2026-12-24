import { BASE, cellBox, type Dir, UNIT } from "../../../core/iso.ts";
import {
  type Board,
  CRATE_INSET,
  heightOf,
  type State,
} from "../../../core/types/climb-sim.ts";
import type { At, IsoItem } from "../../board/IsoPicture";
import { DELTA } from "../../board/steps";
import "./shapes.css";

// The boxes of a Step Up board, for the view and the guide: blocks, crates
// with their planks, the flag in a corner of its cell and the round walker.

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

const groundId = (cell: number) => `cell ${cell}`;
const crateId = (i: number) => `crate ${i}`;

/** The cell of an item, for a tap. */
export function cellOf(state: State, id: string): number {
  const [kind, i] = id.split(" ");
  return (kind === "crate" ? state.crates[Number(i)]?.cell : Number(i)) ?? -1;
}

/** The item the walker stands on. */
export function under(board: Board, state: State): string {
  const z = heightOf(board, state, state.at) - 1;
  const i = state.crates.findIndex((c) => c.cell === state.at && c.z === z);
  return i < 0 ? groundId(state.at) : crateId(i);
}

/** The highest point ever drawn: a walker on a crate on the highest block. */
export const topOf = (board: Board) => Math.max(...board.ground) + 2;

/** The frame and the plank of a crate, on its top. */
function Planks({ at }: { at: At }) {
  const wide = 1 - 2 * CRATE_INSET;
  const p = (x: number, y: number) => {
    const q = at(x * wide, y * wide, 1);
    return `${n(q.x)} ${n(q.y)}`;
  };
  const [a, b] = [0.15, 0.85];
  return (
    <path
      class="climb-planks"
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
    <g class="climb-flag" transform={`translate(${n(tip.x)} ${n(tip.y)})`}>
      <path class="climb-flag__pole" d={`M0 ${n(high)}V0`} />
      <path
        class="climb-flag__cloth"
        d="M0 0C6 -3 11 -2 15 0S23 3 28 0V16C23 19 19 18 15 16S6 13 0 16Z"
      />
    </g>
  );
}

function Walker({ at, dir, bump }: { at: At; dir: Dir; bump?: Bump | null }) {
  const p = at(R, R, 0);
  const toward = (d: Dir, by: number) => {
    const q = at(R + DELTA[d][0] * by, R + DELTA[d][1] * by, 0);
    return { x: q.x - p.x, y: q.y - p.y };
  };
  const look = toward(dir, 0.13);
  const lean = bump ? toward(bump.dir, 0.14) : { x: 0, y: 0 };
  const r = R * UNIT;
  return (
    <g transform={`translate(${n(p.x)} ${n(p.y)})`}>
      <g
        key={bump?.n ?? 0}
        class={bump ? "climb-nudge is-on" : "climb-nudge"}
        style={{ "--nx": `${n(lean.x)}px`, "--ny": `${n(lean.y)}px` }}
      >
        <ellipse rx={r} ry={r * 0.6} class="climb-shade" />
        <path
          class="climb-walker"
          d={`M${-r} -2v${-r}a${r} ${r} 0 0 1 ${2 * r} 0v${r}a${r} ${r * 0.55} 0 0 1 ${-2 * r} 0z`}
        />
        <g transform={`translate(${n(look.x)} ${n(look.y - r * 1.1)})`}>
          <circle class="climb-eye" cx={-4.5} r={2.3} />
          <circle class="climb-eye" cx={4.5} r={2.3} />
        </g>
      </g>
    </g>
  );
}

/** The blocks alone, in the board's two shades: the floor and what stands up. */
export const blocksOf = (w: number, ground: readonly number[]): IsoItem[] =>
  ground.map((z, i) => ({
    id: groundId(i),
    box: cellBox(i % w, Math.floor(i / w), -BASE, z),
    color: z === 0 ? "var(--board-fill-2)" : "var(--board-clue-bg)",
  }));

const flagOn = (x: number, y: number, z: number): IsoItem => ({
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

/** Everything on the board; one of a guide may do without a flag (-1). */
export function itemsOf(
  board: Board,
  state: State,
  dir: Dir,
  bump?: Bump | null,
): IsoItem[] {
  const { w, ground, flag } = board;
  const xy = (cell: number) => [cell % w, Math.floor(cell / w)] as const;
  const [x, y] = xy(state.at);
  const z = heightOf(board, state, state.at);
  return [
    ...blocksOf(w, ground),
    ...state.crates.map((c, i) => ({
      id: crateId(i),
      box: cellBox(...xy(c.cell), c.z, c.z + 1, CRATE_INSET),
      color: CRATE,
      room: CRATE_INSET,
      deco: (at: At) => <Planks at={at} />,
    })),
    ...(flag < 0 ? [] : [flagOn(...xy(flag), ground[flag] ?? 0)]),
    {
      id: "walker",
      box: cellBox(x, y, z, z + 0.9, ROOM),
      room: ROOM,
      ghost: true,
      deco: (at) => <Walker at={at} dir={dir} bump={bump} />,
    },
  ];
}
