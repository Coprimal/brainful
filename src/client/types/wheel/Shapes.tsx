import {
  BASE,
  cellBox,
  type Dir,
  type Point,
  UNIT,
} from "../../../core/iso.ts";
import { WELL } from "../../../core/room.ts";
import {
  type Hall,
  heightsOf,
  type State,
  type Wheel,
  wheelAt,
} from "../../../core/types/wheel-sim.ts";
import { type IsoItem, roundness } from "../../board/IsoPicture";
import {
  type Bump,
  blockOn,
  flagOn,
  gemOn,
  walkerOn,
} from "../../board/RoomPieces";
import "./shapes.css";

// The boxes of a Turntable board, for the view and the guide: blocks, the
// turntables, gems, the flag and the walker.

const TABLE = "color-mix(in oklab, var(--board-key-4) 62%, var(--board-cell))";
/** The room round a cross, so that it stays inside its square as it turns. */
const GAP = 0.08;
/** Half as wide as the button takes a tap, with its socket. */
const PRESS = 0.21;

/** To the cell of an arm, from the middle: north, east, south, west. */
const SIDES = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;

const shape = (points: readonly Point[]) =>
  `M${points.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join("L")}Z`;

/** Of a tapped item: its turntable and, for an arm, which it was at the start. */
export function partOf(id: string): { n: number; arm: number } | null {
  const [kind, n, arm] = id.split(" ");
  if (!["well", "plate", "hub", "button", "arm"].includes(kind as string))
    return null;
  return { n: Number(n), arm: kind === "arm" ? Number(arm) : -1 };
}

/** The cell of an item now, or -1. */
export function cellOf(hall: Hall, { turns }: State, id: string): number {
  const part = partOf(id);
  if (part) {
    if (id.startsWith("hub")) return hall.wheels[part.n]?.cell ?? -1;
    if (part.arm < 0) return -1;
    const side = (part.arm + (turns[part.n] ?? 0)) % 4;
    return hall.wheels[part.n]?.arms[side] ?? -1;
  }
  const [kind, i] = id.split(" ");
  return kind === "flag" || i === undefined ? -1 : Number(i);
}

/** The item the walker stands on. */
export function under(hall: Hall, { at, turns }: State): string {
  const n = wheelAt(hall, at);
  if (n < 0) return `cell ${at}`;
  const side = hall.wheels[n]?.arms.indexOf(at) ?? -1;
  if (side < 0) return `hub ${n}`;
  return `arm ${n} ${(((side - (turns[n] ?? 0)) % 4) + 4) % 4}`;
}

/** The highest point ever drawn: the walker or the flag on the highest block. */
export const topOf = ({ ground, wheels }: Hall) =>
  Math.max(
    ...[...ground, ...wheels.flatMap((w) => [w.middle, ...w.highs])].filter(
      (z) => z !== WELL,
    ),
  ) + 1.45;

/**
 * How deep the button on the middle is pushed in (0 to 1): down as a quarter
 * turn starts, up again as it ends. An undo turns back without it.
 */
function pressed(by: number) {
  if (by >= 0) return 0;
  const gone = 1 - (-by % 90 || 90) / 90;
  return Math.min(1, gone / 0.25, (1 - gone) / 0.4);
}

/** Turntable `n` with its square, turned `quarters` since the start. */
function wheelOn(
  hall: Hall,
  wheel: Wheel,
  n: number,
  quarters: number,
): IsoItem[] {
  const [x, y] = [wheel.cell % hall.w, Math.floor(wheel.cell / hall.w)];
  const turn = { id: `wheel ${n}`, x: x + 0.5, y: y + 0.5, quarters };
  const square = {
    x0: x - 1,
    x1: x + 2,
    y0: y - 1,
    y1: y + 2,
    z0: -BASE,
    z1: -BASE,
  };

  const well: IsoItem = {
    id: `well ${n}`,
    box: square,
    deco: (at) => (
      <path
        class="wheel-well"
        d={shape([at(0, 0, 0), at(3, 0, 0), at(3, 3, 0), at(0, 3, 0)])}
      />
    ),
  };

  /** Four arrows on the rim, one in each corner of the cross. */
  const plate: IsoItem = {
    id: `plate ${n}`,
    box: square,
    turn,
    deco: (at) => {
      const mid = at(1.5, 1.5, 0);
      const r = 1.46 * UNIT;
      const p = (deg: number, far: number) => {
        const t = (deg * Math.PI) / 180;
        return at(1.5 + Math.cos(t) * far, 1.5 + Math.sin(t) * far, 0);
      };
      const arrow = (corner: number) => {
        const [from, neck, tip] = [corner - 27, corner + 5, corner + 27];
        const rim = Array.from(
          { length: 9 },
          (_, i) => from + ((neck - from) * i) / 8,
        );
        return shape([
          ...rim.map((deg) => p(deg, 1.29)),
          p(neck, 1.43),
          p(tip, 1.2),
          p(neck, 0.97),
          ...rim.reverse().map((deg) => p(deg, 1.11)),
        ]);
      };
      return (
        <>
          <ellipse
            class="wheel-disc"
            cx={mid.x}
            cy={mid.y}
            rx={r}
            ry={r * roundness(at)}
          />
          <path
            class="wheel-arrow"
            d={[45, 135, 225, 315].map(arrow).join("")}
          />
        </>
      );
    },
  };

  const hub: IsoItem = {
    id: `hub ${n}`,
    box: cellBox(x, y, -BASE, wheel.middle, GAP),
    turn,
    color: TABLE,
    deco: (at, by) => {
      const mid = 0.5 - GAP;
      const z = BASE + wheel.middle;
      const foot = at(mid, mid, z);
      const top = at(mid, mid, z + 0.2 * (1 - 0.85 * pressed(by)));
      const flat = roundness(at);
      const [r, ry] = [9, 9 * flat];
      return (
        <>
          <ellipse
            class="wheel-socket"
            cx={foot.x}
            cy={foot.y}
            rx={r + 3}
            ry={ry + 3 * flat}
          />
          <path
            class="wheel-pin"
            d={`M${foot.x - r} ${top.y}V${foot.y}a${r} ${ry} 0 0 0 ${2 * r} 0V${top.y}z`}
          />
          <ellipse
            class="wheel-pin is-top"
            cx={top.x}
            cy={top.y}
            rx={r}
            ry={ry}
          />
          <text class="wheel-key" x={top.x} y={top.y + 4}>
            {n + 1}
          </text>
        </>
      );
    },
  };

  /** Where a tap means the button (drawn with the middle), not the middle. */
  const button: IsoItem = {
    id: `button ${n}`,
    box: cellBox(x, y, wheel.middle, wheel.middle + 0.2, 0.5 - PRESS),
    turn,
  };

  const arms = wheel.highs.flatMap((high, own): IsoItem[] => {
    if (high === WELL) return [];
    const [dx, dy] = SIDES[(own + quarters) % 4] as (typeof SIDES)[number];
    const box = cellBox(x + dx, y + dy, -BASE, high, GAP);
    // As far as the middle, which is smaller than its cell too.
    if (dx > 0) box.x0 -= 2 * GAP;
    if (dx < 0) box.x1 += 2 * GAP;
    if (dy > 0) box.y0 -= 2 * GAP;
    if (dy < 0) box.y1 += 2 * GAP;
    return [{ id: `arm ${n} ${own}`, box, turn, color: TABLE }];
  });

  return [well, plate, hub, button, ...arms];
}

/** Everything on the board; one of a guide may do without a flag (-1). */
export function itemsOf(
  hall: Hall,
  state: State,
  dir: Dir,
  bump: Bump | null = null,
): IsoItem[] {
  const { w, ground, wheels, flag } = hall;
  const { at, turns, left } = state;
  const spot = (cell: number, z: number) =>
    [cell % w, Math.floor(cell / w), z] as const;
  const on = wheelAt(hall, at);
  const [x, y] = spot(wheels[on]?.cell ?? 0, 0);
  return [
    ...ground.flatMap((z, cell) =>
      z === WELL ? [] : [blockOn(`cell ${cell}`, spot(cell, z))],
    ),
    ...wheels.flatMap((wheel, n) => wheelOn(hall, wheel, n, turns[n] ?? 0)),
    ...left.map((cell) => gemOn(`gem ${cell}`, spot(cell, ground[cell] ?? 0))),
    ...(flag < 0 ? [] : [flagOn(spot(flag, ground[flag] ?? 0))]),
    {
      ...walkerOn(spot(at, heightsOf(hall, turns)[at] ?? 0), { dir, bump }),
      turn:
        on < 0
          ? undefined
          : {
              id: `wheel ${on}`,
              x: x + 0.5,
              y: y + 0.5,
              quarters: turns[on] ?? 0,
            },
    },
  ];
}
