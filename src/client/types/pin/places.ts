import type { Board, Pin } from "../../../core/types/pin-sim.ts";

// Where all stands on the "pin" board (Pull the Pin), in its own units: the
// rooms, the tubes that lead on from them, the pins in those and the places of
// what lies there. Nothing here moves. No DOM.

export const WIDTH = 360;
export const HEIGHT = 480;

export type Place = readonly [x: number, y: number];
/** What has a place of its own: the acorn, a gem, a fire. Water has a level. */
export type Kind = "a" | "g" | "f";
export const SIZE: Record<Kind, number> = { a: 13, g: 9, f: 11 };

/** Half a room's width, and how far down its floor is where it is lowest. */
const HALF = 46;
export const FLOOR = 56;
/** The ground's floor. */
const GROUND = 466;

export type RoomPlace = {
  /** Its middle and its top. */
  x: number;
  y: number;
  /** Where the floor is lowest, from the middle. */
  low: number;
  /** Its outline, as a path. */
  path: string;
};
/** A pin: its middle, its tilt in degrees and how far it slides out. */
export type Rod = { x: number; y: number; turn: number; out: Place };
export type Places = {
  rooms: RoomPlace[];
  /** By pin, from its room to the end of its way. */
  tubes: Place[][];
  rods: Rod[];
  /** The room under all others, with the basket in it. */
  pit: string;
  basket: Place;
};

const middle = (col: number) => 66 + 114 * col;

export const pathOf = (points: readonly Place[]): string =>
  points
    .map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`)
    .join("");

/** How far down a room's floor is; `x`: from its middle. */
function floorAt(low: number, x: number): number {
  const flat = 13;
  const off = Math.abs(x - low) - flat;
  if (off <= 0) return FLOOR;
  const far = HALF - flat + (x < low ? low : -low);
  return (
    FLOOR - 18 * Math.min(1, off / Math.max(far, 1)) * Math.min(1, far / 25)
  );
}

function outline(x: number, y: number, low: number): string {
  const edge = HALF - 5;
  const [left, right] = [floorAt(low, -edge), floorAt(low, edge)];
  const floor: Place[] = [];
  for (let at = edge; at >= -edge; at -= 4)
    floor.push([x + at, y + floorAt(low, at)]);
  return (
    `M${x - HALF} ${y + 18}Q${x - HALF} ${y} ${x - HALF + 18} ${y}` +
    `H${x + HALF - 18}Q${x + HALF} ${y} ${x + HALF} ${y + 18}` +
    `V${y + right - 6}Q${x + HALF} ${y + right} ${pathOf(floor).slice(1)}` +
    `Q${x - HALF} ${y + left} ${x - HALF} ${y + left - 6}Z`
  );
}

export function placesOf(b: Board, rows: number): Places {
  const high = rows === 4 ? 99 : 126;
  const top = (row: number) => 14 + high * row;
  const pit = top(rows) + 6;
  const rooms = b.rooms.map(({ col, row }, i): RoomPlace => {
    const sides = b.pins.filter((p) => p.room === i).map((p) => p.side);
    const low = sides.includes("l") ? -31 : sides.includes("r") ? 31 : 0;
    const [x, y] = [middle(col), top(row)];
    return { x, y, low, path: outline(x, y, low) };
  });
  const tubeOf = ({ room, side, to }: Pin): Place[] => {
    const { x, y, low } = rooms[room];
    const end = to === null ? pit : rooms[to].y + 10;
    if (side === "d")
      return [
        [x + low, y + 50],
        [x + low, end],
      ];
    const k = side === "l" ? -1 : 1;
    return [
      [x + 34 * k, y + 43],
      [x + 52 * k, y + 50],
      [x + 90 * k, end - 14],
      [x + 90 * k, end],
    ];
  };
  const tubes = b.pins.map(tubeOf);
  const rods = b.pins.map(({ room, side }, i): Rod => {
    if (side === "d") {
      const [x, y] = tubes[i][0];
      // Away from the room's side pin.
      const k = rooms[room].low > 0 ? -1 : 1;
      return { x, y: y + 11, turn: k > 0 ? 0 : 180, out: [40 * k, 0] };
    }
    const k = side === "l" ? -1 : 1;
    const [x, y] = tubes[i][1];
    return { x: x - 2 * k, y: y - 2, turn: -90 + 22 * k, out: [0, -40] };
  });
  return {
    rooms,
    tubes,
    rods,
    pit:
      `M8 ${pit + 20}Q8 ${pit} 28 ${pit}H332Q352 ${pit} 352 ${pit + 20}` +
      "V468H8Z",
    basket: [middle(b.basket), 452],
  };
}

/** Along the floor from its lowest place, and the layer: three things lie on
 * the floor and the next ones between and on them. */
const SLOPE = [
  [0, 0],
  [25, 0],
  [48, 0],
  [12.5, 1],
  [36.5, 1],
  [59, 1],
  [25, 2],
] as const;
const FLAT = [
  [0, 0],
  [25, 0],
  [-25, 0],
  [12.5, 1],
  [-12.5, 1],
  [34, 1],
  [0, 2],
] as const;
const LAYER = 20;
/** In the basket beside each other, the third one between them. */
const IN_BASKET = [-11, 11, 0];

/** Where the `n`th thing in a room lies, or on the ground (null) in `col`. */
export function spotOf(
  p: Places,
  room: number | null,
  col: number,
  n: number,
  kind: Kind,
): Place {
  if (room === null && middle(col) === p.basket[0])
    return kind === "a"
      ? [p.basket[0], 440]
      : [p.basket[0] + IN_BASKET[n % IN_BASKET.length], 446];
  const { x, y, low } =
    room === null ? { x: middle(col), y: 0, low: 0 } : p.rooms[room];
  const slots = low === 0 ? FLAT : SLOPE;
  const [along, layer] = slots[n % slots.length];
  const at = low > 0 ? low - along : low + along;
  const up = SIZE[kind] + LAYER * layer;
  if (room === null) return [x + at, GROUND - up];
  return [x + at, y + floorAt(low, at) - up - 2];
}

/** From a rod's middle to its point, and to its ring's middle. */
const POINT = -15;
export const RING = 26;

/** The middle of a pin's ring: where a hand takes it. */
export function gripOf({ rods }: Places, pin: number): Place {
  const { x, y, turn } = rods[pin];
  const a = (turn * Math.PI) / 180;
  return [x + RING * Math.cos(a), y + RING * Math.sin(a)];
}

/** The nearest of the pins still in, less than `near` from a point; or null. */
export function pinAt(
  { rods }: Places,
  isIn: readonly boolean[],
  [px, py]: Place,
  near: number,
): number | null {
  let hit: number | null = null;
  let nearest = near;
  rods.forEach(({ x, y, turn }, pin) => {
    if (!isIn[pin]) return;
    const a = (turn * Math.PI) / 180;
    const [dx, dy] = [px - x, py - y];
    const along = dx * Math.cos(a) + dy * Math.sin(a);
    const aside = dy * Math.cos(a) - dx * Math.sin(a);
    const over = along - Math.max(POINT, Math.min(RING + 7, along));
    const far = Math.hypot(over, aside);
    if (far >= nearest) return;
    nearest = far;
    hit = pin;
  });
  return hit;
}
