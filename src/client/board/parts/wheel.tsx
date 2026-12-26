import { BASE, cellBox, type Point, UNIT } from "../../../core/iso.ts";
import { WELL } from "../../../core/room.ts";
import { type IsoItem, roundness } from "../IsoPicture";
import "./wheel.css";

// A turntable: its square, the disc, the middle with its button and the arms,
// drawn once for every type that has one.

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

/**
 * How deep the button on the middle is pushed in (0 to 1): down as a quarter
 * turn starts, up again as it ends. An undo turns back without it.
 */
function pressed(by: number) {
  if (by >= 0) return 0;
  const gone = 1 - (-by % 90 || 90) / 90;
  return Math.min(1, gone / 0.25, (1 - gone) / 0.4);
}

type Wheel = {
  /** The cell of its middle. */
  x: number;
  y: number;
  /** How high the middle stands. */
  middle: number;
  /** The heights of its arms at the start: north, east, south, west, or a `WELL`. */
  highs: readonly number[];
  /** How often it was turned since the start. */
  quarters: number;
  /** The number on its button. */
  digit: number;
  /** The id of each part; an arm is named by its place in `highs`. */
  idOf: (
    part: "wheel" | "well" | "plate" | "hub" | "button" | "arm",
    arm?: number,
  ) => string;
};

/** A turntable with its square; `wheel` is the id of what turns together. */
export function wheelOn({
  x,
  y,
  middle,
  highs,
  quarters,
  digit,
  idOf,
}: Wheel): IsoItem[] {
  const turn = { id: idOf("wheel"), x: x + 0.5, y: y + 0.5, quarters };
  const square = {
    x0: x - 1,
    x1: x + 2,
    y0: y - 1,
    y1: y + 2,
    z0: -BASE,
    z1: -BASE,
  };

  const well: IsoItem = {
    id: idOf("well"),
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
    id: idOf("plate"),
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
    id: idOf("hub"),
    box: cellBox(x, y, -BASE, middle, GAP),
    turn,
    color: TABLE,
    deco: (at, by) => {
      const mid = 0.5 - GAP;
      const z = BASE + middle;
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
            {digit}
          </text>
        </>
      );
    },
  };

  /** Where a tap means the button (drawn with the middle), not the middle. */
  const button: IsoItem = {
    id: idOf("button"),
    box: cellBox(x, y, middle, middle + 0.2, 0.5 - PRESS),
    turn,
  };

  const arms = highs.flatMap((high, own): IsoItem[] => {
    if (high === WELL) return [];
    const [dx, dy] = SIDES[(own + quarters) % 4] as (typeof SIDES)[number];
    const box = cellBox(x + dx, y + dy, -BASE, high, GAP);
    // As far as the middle, which is smaller than its cell too.
    if (dx > 0) box.x0 -= 2 * GAP;
    if (dx < 0) box.x1 += 2 * GAP;
    if (dy > 0) box.y0 -= 2 * GAP;
    if (dy < 0) box.y1 += 2 * GAP;
    return [{ id: idOf("arm", own), box, turn, color: TABLE }];
  });

  return [well, plate, hub, button, ...arms];
}
