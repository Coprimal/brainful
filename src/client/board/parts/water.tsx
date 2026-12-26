import { cellBox } from "../../../core/iso.ts";
import { type At, type IsoItem, roundness } from "../IsoPicture";
import "./water.css";

// The water on a cell with its waves, the valves that move it and what is sunk
// in it, drawn once for every type that has them.

type Spot = readonly [x: number, y: number, z: number];

const n = (v: number) => v.toFixed(1);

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

type Water = {
  /** How high it stands; `z` is the height it starts from. */
  top: number;
  /** The id of the gliding item at that height: see `IsoItem`. */
  upTo: string;
  /** The cell: it picks the waves. */
  cell: number;
  /** What can be sunk there and look out: see `IsoItem`. */
  above?: readonly string[];
};

/** The water of a cell, from `z` up. */
export const waterOn = (
  id: string,
  [x, y, z]: Spot,
  { top, upTo, cell, above }: Water,
): IsoItem => ({
  id,
  box: cellBox(x, y, z, top),
  upTo,
  above,
  color: "var(--board-water)",
  opacity: 0.5,
  deco: (at) => <Waves at={at} cell={cell} />,
});

/** Nothing to see: where the water stands, for the clock. */
export const surfaceOn = (id: string, water: number): IsoItem => ({
  id,
  box: { x0: 0, x1: 0, y0: 0, y1: 0, z0: water, z1: water },
  room: 0,
  ghost: true,
});

/** Where a valve's post stands on its cell, clear of the walker. */
const POST = { from: 0.08, to: 0.22 };
const POST_HIGH = 1.05;
/** Its wheel looks out this far above the post: a picture is cut to boxes. */
const WHEEL_HIGH = 0.4;

/** The wheel is tapped as its cell: it is much wider than its post. */
export const valveWheelOn = (id: string, [x, y, z]: Spot): IsoItem => ({
  id,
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
export const SUNK_HIGH = { valve: 0.5, flag: 0.75 };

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

type Look = {
  /** The height it sets the water to: the number on its wheel. */
  level: number;
  /** It stands clear of the water. */
  isUp: boolean;
  /** It can be turned now. */
  isNear: boolean;
  /** How far its wheel is turned, in degrees. */
  turn: number;
};

/** A valve on the floor of a cell. */
export const valveOn = (
  id: string,
  [x, y, z]: Spot,
  { level, isUp, isNear, turn }: Look,
): IsoItem => ({
  id,
  box: {
    x0: x + POST.from,
    x1: x + POST.to,
    y0: y + POST.from,
    y1: y + POST.to,
    z0: z,
    z1: z + (isUp ? POST_HIGH + WHEEL_HIGH : SUNK_HIGH.valve),
  },
  deco: (at) => (
    <Valve
      at={at}
      high={isUp ? POST_HIGH : SUNK_HIGH.valve}
      level={level}
      isNear={isNear}
      turn={turn}
    />
  ),
});

/** Under water a thing is drawn with its floor, so that the water covers it. */
export function sunk(floor: IsoItem, thing: IsoItem): IsoItem {
  const [dx, dy, dz] = [
    thing.box.x0 - floor.box.x0,
    thing.box.y0 - floor.box.y0,
    thing.box.z0 - floor.box.z0,
  ];
  return {
    ...floor,
    deco: (at, by) => thing.deco?.((x, y, z) => at(x + dx, y + dy, z + dz), by),
  };
}
