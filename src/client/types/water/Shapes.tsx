import { cellBox, type Dir } from "../../../core/iso.ts";
import {
  heightOf,
  isDry,
  MAX_WATER,
  type Pool,
  type State,
  turnable,
  valveOf,
} from "../../../core/types/water-sim.ts";
import { type At, type IsoItem, roundness } from "../../board/IsoPicture";
import { type Bump, blockOn, flagOn, walkerOn } from "../../board/RoomPieces";
import "./shapes.css";

// The boxes of a Water Level board, for the view and the guide: blocks, the
// water on the low ones, valves and gems, the flag and the walker.

const n = (v: number) => v.toFixed(1);

const groundId = (cell: number) => `cell ${cell}`;
const waterId = (cell: number) => `water ${cell}`;

/** The cell of an item, for a tap, or -1. */
export function cellOf(id: string): number {
  const [kind, i] = id.split(" ");
  return kind === "flag" || i === undefined ? -1 : Number(i);
}

/** The item the walker stands or swims on. */
export const under = (pool: Pool, { at, water }: State): string =>
  isDry(pool, at, water) ? groundId(at) : waterId(at);

/** The highest point ever drawn: the walker or the flag on the highest block. */
export const topOf = (pool: Pick<Pool, "ground">) =>
  Math.max(MAX_WATER, ...pool.ground) + 1.45;

/** Two short waves, not the same ones on every cell. */
function Waves({ at, cell }: { at: At; cell: number }) {
  const wave = (x: number, y: number) => {
    const p = at(x, y, 0);
    return `M${n(p.x - 8)} ${n(p.y)}q4 -3 8 0t8 0`;
  };
  return (
    <path
      class="water-wave"
      d={cell % 2 ? wave(0.35, 0.4) + wave(0.7, 0.72) : wave(0.65, 0.35)}
    />
  );
}

/** Where a valve's post stands on its cell, clear of the walker. */
const POST = { from: 0.08, to: 0.22 };
const POST_HIGH = 1.05;
/** Its wheel looks out this far above the post: a picture is cut to boxes. */
const WHEEL_HIGH = 0.4;

/** The wheel is tapped as its cell: it is much wider than its post. */
const wheelOn = (
  cell: number,
  [x, y, z]: readonly [number, number, number],
): IsoItem => ({
  id: `wheel ${cell}`,
  box: {
    x0: x,
    x1: x + POST.from + POST.to,
    y0: y,
    y1: y + POST.from + POST.to,
    z0: z + 0.9,
    z1: z + 1.25,
  },
});

/** Under water a post and a pole are this high, so that nothing looks out. */
const SUNK_HIGH = { valve: 0.5, flag: 0.75 };

/** A post with a hand wheel that shows its number, always turned to us. */
function Valve(props: {
  at: At;
  high: number;
  level: number;
  isNear: boolean;
  turn: number;
}) {
  const { at, high, level, isNear, turn } = props;
  const mid = (POST.to - POST.from) / 2;
  const foot = at(mid, mid, 0);
  const tip = at(mid, mid, high);
  return (
    <g class="water-valve">
      <ellipse
        class="water-post"
        cx={foot.x}
        cy={foot.y}
        rx={6}
        ry={6 * roundness(at)}
      />
      <path
        class="water-stem"
        d={`M${n(foot.x)} ${n(foot.y)}L${n(tip.x)} ${n(tip.y)}`}
      />
      <g transform={`translate(${n(tip.x)} ${n(tip.y)})`}>
        <g class={isNear ? "water-hub is-near" : "water-hub"}>
          <g class="water-wheel" style={{ transform: `rotate(${turn}deg)` }}>
            {[0, 60, 120, 180, 240, 300].map((a) => (
              <circle key={a} r={2.9} cx={11.2} transform={`rotate(${a})`} />
            ))}
            <circle r={11} />
          </g>
          <circle class="water-dial" r={8.2} />
          <text class="water-number" y={4.6}>
            {level}
          </text>
        </g>
      </g>
    </g>
  );
}

/** A cut stone over the middle of its cell. */
function Gem({ at }: { at: At }) {
  const foot = at(0.25, 0.25, 0);
  const tip = at(0.25, 0.25, 0.45);
  return (
    <g class="water-gem">
      <ellipse
        class="water-shade"
        cx={foot.x}
        cy={foot.y}
        rx={9}
        ry={9 * roundness(at)}
      />
      <g transform={`translate(${n(tip.x)} ${n(tip.y)})`}>
        <path class="water-gem__stone" d="M-11 -4L-6 -10H6L11 -4L0 10Z" />
        <path class="water-gem__light" d="M-11 -4L-6 -10H0L-4 -4L0 10Z" />
        <path class="water-gem__edge" d="M-11 -4H11M-4 -4L0 10L4 -4L0 -10Z" />
      </g>
    </g>
  );
}

/** Under water a thing is drawn with its floor, so that the water covers it. */
function sunk(floor: IsoItem, thing: IsoItem): IsoItem {
  const [dx, dy, dz] = [
    thing.box.x0 - floor.box.x0,
    thing.box.y0 - floor.box.y0,
    thing.box.z0 - floor.box.z0,
  ];
  return {
    ...floor,
    deco: (at) => thing.deco?.((x, y, z) => at(x + dx, y + dy, z + dz)),
  };
}

/** Everything on the board; one of a guide may do without a flag (-1). */
export function itemsOf(
  pool: Pool,
  state: State,
  dir: Dir,
  {
    bump,
    turns,
  }: { bump?: Bump | null; turns?: ReadonlyMap<number, number> } = {},
): IsoItem[] {
  const { w, ground, items } = pool;
  const { at, water, left } = state;
  const near = turnable(pool, state) !== null;
  const xy = (cell: number) => [cell % w, Math.floor(cell / w)] as const;

  const thingOn = (cell: number): IsoItem | null => {
    const [x, y] = xy(cell);
    const z = ground[cell] ?? 0;
    const isUp = isDry(pool, cell, water);
    if (cell === pool.flag)
      return flagOn([x, y, z], isUp ? undefined : SUNK_HIGH.flag);
    if (left.includes(cell))
      return {
        id: `gem ${cell}`,
        box: cellBox(x, y, z, z + 0.8, 0.25),
        deco: (at) => <Gem at={at} />,
      };
    const level = valveOf(items[cell]);
    if (level === null) return null;
    return {
      id: `valve ${cell}`,
      box: {
        x0: x + POST.from,
        x1: x + POST.to,
        y0: y + POST.from,
        y1: y + POST.to,
        z0: z,
        z1: z + POST_HIGH + WHEEL_HIGH,
      },
      deco: (at) => (
        <Valve
          at={at}
          high={isUp ? POST_HIGH : SUNK_HIGH.valve}
          level={level}
          isNear={near && cell === state.at}
          turn={60 * (turns?.get(cell) ?? 0)}
        />
      ),
    };
  };

  const [x, y] = xy(at);
  return [
    ...ground.flatMap((z, cell) => {
      const [x, y] = xy(cell);
      const floor = blockOn(groundId(cell), [x, y, z]);
      const thing = thingOn(cell);
      const all = !thing
        ? [floor]
        : isDry(pool, cell, water)
          ? [floor, thing]
          : [sunk(floor, thing)];
      // Only where a tap does something: it covers cells behind it.
      const isNear =
        Math.abs(x - (at % w)) + Math.abs(y - Math.floor(at / w)) < 2;
      if (isNear && valveOf(items[cell]) !== null && isDry(pool, cell, water))
        all.push(wheelOn(cell, [x, y, z]));
      if (z >= MAX_WATER) return all;
      return [
        ...all,
        {
          id: waterId(cell),
          box: cellBox(x, y, z, Math.max(z, water)),
          upTo: "surface",
          color: "var(--board-water)",
          opacity: 0.5,
          deco: (at: At) => <Waves at={at} cell={cell} />,
        },
      ];
    }),
    // Nothing to see: where the water stands, for the clock.
    {
      id: "surface",
      box: { x0: 0, x1: 0, y0: 0, y1: 0, z0: water, z1: water },
      room: 0,
      ghost: true,
    },
    {
      ...walkerOn([x, y, heightOf(pool, at, water)], {
        dir,
        bump,
        isAfloat: !isDry(pool, at, water),
      }),
      on: "surface",
    },
  ];
}
