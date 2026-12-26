import type { Dir } from "../iso.ts";
import {
  type Allowed,
  type Boxed,
  beside,
  canWalk,
  DIRS,
  type Move,
  type RoomData,
  type RoomGame,
  roomProblem,
  WELL,
} from "../room.ts";

// The rules of Challenge Rooms, without zod so that the client shares them: the
// mechanics of eleven types and the spring tile, all in one room.
//
// On foot one walks level, one step up, or down from any height, always on the
// highest thing in a cell. A crate on one's own level is pushed when nothing
// behind it stands higher than its foot, else it is climbed; metal is always
// climbed. A room with a fan gives wings: off an edge two steps high or more one
// glides, over the gaps of a turntable too, but never ends in one. For all else
// a gap is a wall.
//
// One move goes in this order. The step, or the tap. Soft ground sinks a step as
// soon as a walker leaves it who stood on the ground itself, before a spring
// throws them and before the other walker goes. Everything comes to rest on what
// is under it: wood and walkers float, metal sinks, a block stays on its rail, a
// crate in the bubble keeps its height unless what is under it comes higher.
// Then the plates are looked at once, and the lifts move with all that stands on
// them. A plate is pressed by what touches it: a walker, a crate or metal, but
// none that floats or is in the bubble.
//
// Valves, fans, springs, gems and flags work only dry. No crate and no metal
// comes onto one of them (a gem that is taken is none any more), and nothing
// onto a walker. A spring throws who steps onto it one cell its way, onto
// anything up to three steps higher; each throws once in a move. A turntable
// takes along all on its arms, a block all that is stacked on it, and a crate
// that goes sideways with them forgets its last push. A block does not start
// when a walker, a crate or metal is in a cell on its way.
//
// With two walkers a press moves both, the front one first, the lower one first
// of two on top of each other. Won when a walker stands on each flag, with every
// gem.

/** All there is, in the order in which a level is described. */
export const MECHANICS = [
  "crate",
  "water",
  "magnet",
  "bubble",
  "spring",
  "wind",
  "rewind",
  "lift",
  "wheel",
  "rails",
  "twins",
  "sink",
] as const;
export type Mechanic = (typeof MECHANICS)[number];

/** How far over its floor a fan holds the walker. */
export const LIFT = 3;
/** How much higher a spring throws. */
const THROW = 3;

// ---- a level ------------------------------------------------------------

/** The way a block goes first: over the board as a step does, or `^` up. */
export const WAYS = [...DIRS, "^"] as const;

/** `x`, `y`, `z`: where the block starts, `z` being the height of its foot. */
export type RailPart = {
  x: number;
  y: number;
  z: number;
  dir: (typeof WAYS)[number];
  len: number;
};

/**
 * `x`, `y`: its middle; `middle`: how high that is; `arms`: the heights of the
 * arms at the start, to the north (row 0), east, south and west, `-` for none.
 */
export type WheelPart = { x: number; y: number; middle: number; arms: string };

/**
 * `items`: `S` walkers, `F` flags, `G` gems; `B` a plain crate, `O` one for the
 * bubble, `C` one that goes back; `+` and `-` metal that comes and goes away;
 * `0 1 2` valves; `W` fans; `^ > v <` springs; `p q` plates, `P Q` the lifts of
 * the same color. `soft`: `#` where the ground gives way. `water`: how high it
 * stands at the start; `up`: how far the lifts rise. The ground under a
 * turntable is `.`.
 */
export type ComboData = RoomData & {
  soft?: string[] | undefined;
  water?: number | undefined;
  up?: number | undefined;
  rails?: RailPart[] | undefined;
  wheels?: WheelPart[] | undefined;
};

const SPRINGS: Readonly<Record<string, Dir>> = {
  "^": "U",
  ">": "R",
  v: "D",
  "<": "L",
};
const ARROWS = "^>v<";
const VALVES = "012";
/** What no crate and no metal comes onto; a gem only while it is there. */
const SIGNS = `F${VALVES}W${ARROWS}`;
const PLATES = ["p", "q"];
const METAL = "+-";
const CRATES = "BOC";

const has = (chars: string) => (data: ComboData) =>
  data.items.some((row) => [...row].some((c) => chars.includes(c)));

const IS_IN: Record<Mechanic, (data: ComboData) => boolean> = {
  crate: has("B"),
  water: has(VALVES),
  magnet: has(METAL),
  bubble: has("O"),
  spring: has(ARROWS),
  wind: has("W"),
  rewind: has("C"),
  lift: has("pqPQ"),
  wheel: ({ wheels = [] }) => wheels.length > 0,
  rails: ({ rails = [] }) => rails.length > 0,
  twins: ({ items }) => items.join("").split("S").length > 2,
  sink: ({ soft = [] }) => soft.some((row) => row.includes("#")),
};

/** The mechanics of a room, in the order of `MECHANICS`. */
export const mechanicsOf = (data: ComboData): Mechanic[] =>
  MECHANICS.filter((m) => IS_IN[m](data));

// ---- the room -----------------------------------------------------------

/**
 * What is one step high and no walker. `kind`: its character in `items`, or `R`
 * for a block on a rail. `was`: where the last push took a `C` from.
 */
export type Box = Boxed & { kind: string; was: Boxed | null };

/** `stops`: every place of the block, from where it starts to the other end. */
export type Rail = { dir: RailPart["dir"]; stops: readonly Boxed[] };

/** `arms`: its cells, north, east, south, west; `highs`: how high they start. */
export type Wheel = {
  cell: number;
  middle: number;
  arms: readonly number[];
  highs: readonly number[];
};

/** A plate and the lifts of its color (cells). */
export type Pair = { plate: number; lifts: readonly number[] };

type Tapped = "bubble" | "rewind" | "rails" | "wheel" | "water";

/**
 * A thing with a digit of its own. `n`: the index of its box, rail or
 * turntable, or the cell of a valve.
 */
export type Tap = { letter: string; mechanic: Tapped; n: number };

/**
 * Cell i is (i % w, floor(i / w)). `floor`: the heights at the start, a `WELL`
 * for a gap; `boxes`: the loose ones in reading order, then those on `rails`;
 * all others but `springs` (by cell) are lists of cells.
 */
export type Hall = {
  w: number;
  h: number;
  items: readonly string[];
  floor: readonly number[];
  water: number;
  up: number;
  starts: readonly number[];
  flags: readonly number[];
  gems: readonly number[];
  fans: readonly number[];
  soft: readonly number[];
  springs: Readonly<Record<number, Dir>>;
  boxes: readonly Box[];
  rails: readonly Rail[];
  wheels: readonly Wheel[];
  pairs: readonly Pair[];
  taps: readonly Tap[];
  /** The kinds of boxes that can be pushed. */
  pushed: string;
  hasMagnet: boolean;
  /** Whether a head can be climbed. */
  hasHeads: boolean;
};

function railOf(size: Pick<Hall, "w" | "h">, part: RailPart): Rail {
  const { x, y, z, dir, len } = part;
  const stops = [{ cell: y * size.w + x, z }];
  for (let n = 1; n <= len; n++) {
    const { cell } = stops[n - 1];
    // It ends early where it leaves the board.
    const next = dir === "^" ? cell : beside(size, cell, dir);
    if (next < 0) break;
    stops.push({ cell: next, z: dir === "^" ? z + n : z });
  }
  return { dir, stops };
}

function wheelOf(w: number, { x, y, middle, arms }: WheelPart): Wheel {
  const cell = y * w + x;
  return {
    cell,
    middle,
    arms: [cell - w, cell + 1, cell + w, cell - 1],
    highs: [...arms].map((c) => (c === "-" ? WELL : Number(c))),
  };
}

/** The heights with `wheel` turned so many quarters. */
function turnedFloor(
  floor: readonly number[],
  { cell, middle, arms, highs }: Wheel,
  turns: number,
): number[] {
  const all = [...floor];
  all[cell] = middle;
  for (const [side, arm] of arms.entries())
    all[arm] = highs[(side + 4 - (turns % 4)) % 4];
  return all;
}

/** The room of `data`, which need not be a level: a guide's is none. */
export function hallOf(data: ComboData): Hall {
  const { ground, soft = [], rails = [], wheels = [] } = data;
  const size = { w: ground[0].length, h: ground.length };
  const items = [...data.items.join("")];
  const cellsOf = (chars: string, all = items) =>
    all.flatMap((c, i) => (chars.includes(c) ? [i] : []));
  const base = [...ground.join("")].map((c) => (c === "." ? WELL : Number(c)));
  const wheelsIn = wheels.map((part) => wheelOf(size.w, part));
  const railsIn = rails.map((part) => railOf(size, part));
  const loose = cellsOf(CRATES + METAL).map((cell) => ({
    kind: items[cell],
    cell,
    z: base[cell],
    was: null,
  }));
  const tapOf = (mechanic: Tapped) => (n: number) => ({ mechanic, n });
  const taps = [
    ...loose.flatMap(({ kind }, n) =>
      kind === "O"
        ? [tapOf("bubble")(n)]
        : kind === "C"
          ? [tapOf("rewind")(n)]
          : [],
    ),
    ...[...rails.keys()].map(tapOf("rails")),
    ...[...wheels.keys()].map(tapOf("wheel")),
    ...cellsOf(VALVES).map(tapOf("water")),
  ];
  const starts = cellsOf("S");
  return {
    ...size,
    items,
    floor: wheelsIn.reduce((all, wheel) => turnedFloor(all, wheel, 0), base),
    water: data.water ?? 0,
    up: data.up ?? 1,
    starts,
    flags: cellsOf("F"),
    gems: cellsOf("G"),
    fans: cellsOf("W"),
    soft: cellsOf("#", [...soft.join("")]),
    springs: Object.fromEntries(
      cellsOf(ARROWS).map((cell) => [cell, SPRINGS[items[cell]]]),
    ),
    boxes: [
      ...loose,
      ...railsIn.map(({ stops }) => ({ kind: "R", ...stops[0], was: null })),
    ],
    rails: railsIn,
    wheels: wheelsIn,
    pairs: PLATES.flatMap((color) =>
      cellsOf(color).map((plate) => ({
        plate,
        lifts: cellsOf(color.toUpperCase()),
      })),
    ),
    taps: taps.map((tap, i) => ({ letter: String(i + 1), ...tap })),
    pushed: CRATES,
    // With two walkers nobody could say who holds it.
    hasMagnet: starts.length === 1 && cellsOf(METAL).length > 0,
    hasHeads: true,
  };
}

const noTap =
  (mechanic: Tapped) =>
  ({ taps }: Hall): Partial<Hall> => ({
    taps: taps.filter((tap) => tap.mechanic !== mechanic),
  });

/**
 * What a room loses without one of its mechanics. All things stay where they
 * are, keep their digits, and still take no crate.
 */
const OFF: Record<Mechanic, (hall: Hall) => Partial<Hall>> = {
  crate: ({ pushed }) => ({ pushed: pushed.replace("B", "") }),
  water: noTap("water"),
  magnet: () => ({ hasMagnet: false }),
  bubble: noTap("bubble"),
  spring: () => ({ springs: {} }),
  wind: () => ({ fans: [] }),
  rewind: noTap("rewind"),
  lift: () => ({ pairs: [] }),
  wheel: noTap("wheel"),
  rails: noTap("rails"),
  twins: () => ({ hasHeads: false }),
  sink: () => ({ soft: [] }),
};

// ---- what a level may have ----------------------------------------------

const MIN_MECHANICS = 2;
const MAX_MECHANICS = 5;
const MAX_GEMS = 3;
const MAX_WALKERS = 2;
/** Loose crates and metal. */
const MAX_BOXES = 3;
const MAX_VALVES = 3;
export const MAX_WATER = 2;
const MAX_FANS = 2;
const MAX_SPRINGS = 2;
const MAX_LIFTS = 3;
export const MAX_UP = 2;
const MAX_SOFT = 8;
export const MAX_RAILS = 4;
/** The longest rail, in cells sideways or in steps up. */
export const MAX_LONG = 3;
const MAX_RISE = 2;
export const MAX_WHEELS = 1;
/** The highest middle of a turntable. */
export const MAX_MIDDLE = 2;
/** The highest foot of a crate, of metal and of a block on its rail. */
const MAX_FOOT = 2;
/** The highest place of a lift. */
const MAX_LIFTED = 3;
/** Each digit is one character. */
const MAX_TAPS = 9;

const upTo = (most: number, chars: string): Allowed =>
  Object.fromEntries([...chars].map((c) => [c, [0, most]]));

const ALLOWED: Allowed = {
  S: [1, MAX_WALKERS],
  F: [1, MAX_WALKERS],
  ...upTo(MAX_GEMS, "G"),
  ...upTo(MAX_BOXES, CRATES + METAL),
  ...upTo(MAX_VALVES, VALVES),
  ...upTo(MAX_FANS, "W"),
  ...upTo(MAX_SPRINGS, ARROWS),
  ...upTo(1, "pq"),
  ...upTo(MAX_LIFTS, "PQ"),
};

/** The most of several characters together. */
const TOTALS: readonly (readonly [string, number, string])[] = [
  [CRATES + METAL, MAX_BOXES, "too-many-boxes"],
  [VALVES, MAX_VALVES, "too-many-valves"],
  [ARROWS, MAX_SPRINGS, "too-many-springs"],
  ["PQ", MAX_LIFTS, "too-many-lifts"],
];

/** What can't be in one room: who holds the magnet, what swims over a gap? */
const APART: readonly (readonly [Mechanic, Mechanic])[] = [
  ["twins", "magnet"],
  ["twins", "wind"],
  ["water", "wheel"],
];
/** What presses a plate; a block on a rail never gets there. */
const WEIGHTS: readonly Mechanic[] = [
  "crate",
  "magnet",
  "bubble",
  "rewind",
  "twins",
];

const isWhole = (v: unknown, least: number, most: number): v is number =>
  Number.isInteger(v) && (v as number) >= least && (v as number) <= most;

function softProblem(soft: unknown, w: number, h: number) {
  if (soft === undefined) return undefined;
  if (
    !Array.isArray(soft) ||
    soft.length !== h ||
    !soft.every((r) => typeof r === "string" && r.length === w)
  )
    return "size";
  const text = soft.join("");
  if (!/^[.#]*$/.test(text)) return "bad-character";
  return text.split("#").length - 1 > MAX_SOFT ? "too-many-soft" : undefined;
}

function wheelsProblem(wheels: unknown, w: number, h: number) {
  if (wheels === undefined) return undefined;
  if (!Array.isArray(wheels) || wheels.length > MAX_WHEELS)
    return "wheel-count";
  for (const wheel of wheels as unknown[]) {
    if (typeof wheel !== "object" || wheel === null) return "bad-wheel";
    const { x, y, middle, arms } = wheel as Record<string, unknown>;
    if (!isWhole(x, 1, w - 2) || !isWhole(y, 1, h - 2))
      return "wheel-off-board";
    if (!isWhole(middle, 0, MAX_MIDDLE)) return "bad-middle";
    if (typeof arms !== "string" || !/^[0-3-]{4}$/.test(arms))
      return "bad-arms";
    if (arms === "----") return "no-arms";
  }
  return undefined;
}

function railsProblem(rails: unknown, w: number, h: number) {
  if (rails === undefined) return undefined;
  if (!Array.isArray(rails) || rails.length > MAX_RAILS) return "rail-count";
  for (const rail of rails as unknown[]) {
    if (typeof rail !== "object" || rail === null) return "bad-rail";
    const { x, y, z, dir, len } = rail as Record<string, unknown>;
    if (!isWhole(x, 0, w - 1) || !isWhole(y, 0, h - 1)) return "rail-off-board";
    if (!isWhole(z, 0, MAX_FOOT)) return "bad-foot";
    const way = WAYS.find((one) => one === dir);
    if (way === undefined) return "bad-way";
    if (!isWhole(len, 1, way === "^" ? MAX_RISE : MAX_LONG))
      return "bad-length";
    const { stops } = railOf({ w, h }, { x, y, z, dir: way, len });
    if (stops.length <= len) return "rail-off-board";
    if (stops.some((stop) => stop.z > MAX_FOOT)) return "rail-too-high";
  }
  return undefined;
}

/** What a turntable, soft ground and rails say about their cells. */
function groundProblem(hall: Hall, ground: string): string | undefined {
  const { w, items, wheels, soft, rails } = hall;
  const under = wheels.flatMap(({ cell }) =>
    [-w, 0, w].flatMap((row) => [-1, 0, 1].map((x) => cell + row + x)),
  );
  if ([...ground].some((c, i) => (c === ".") !== under.includes(i)))
    return "bad-ground";
  const isTaken = (cell: number) => items[cell] !== ".";
  if (under.some(isTaken)) return "item-on-wheel";
  if (soft.some(isTaken)) return "item-on-soft";
  if (soft.some((cell) => under.includes(cell))) return "soft-on-wheel";
  const tracks = new Set<number>();
  for (const { stops } of rails) {
    const cells = new Set(stops.map(({ cell }) => cell));
    for (const cell of cells) {
      if (isTaken(cell)) return "item-on-rail";
      if (soft.includes(cell)) return "soft-on-rail";
      if (under.includes(cell)) return "rail-on-wheel";
      if (tracks.has(cell)) return "rails-cross";
      if (Number(ground[cell]) > stops[0].z) return "rail-in-floor";
      tracks.add(cell);
    }
  }
  return undefined;
}

/** Whether what is in the room goes together. */
function mixProblem(data: ComboData): string | undefined {
  const mechanics = mechanicsOf(data);
  const isIn = (m: Mechanic) => mechanics.includes(m);
  if (APART.some((two) => two.every(isIn))) return "not-together";
  if (isIn("lift") && !WEIGHTS.some(isIn)) return "lift-without-weight";
  return mechanics.length < MIN_MECHANICS || mechanics.length > MAX_MECHANICS
    ? "mechanic-count"
    : undefined;
}

/** Why `data` is no level, or undefined when it is one. Never throws. */
export function levelProblem(data: unknown): string | undefined {
  const problem = roomProblem(data, ALLOWED, true);
  if (problem) return problem;
  const level = data as ComboData;
  const [w, h] = [level.ground[0].length, level.ground.length];
  const bad =
    softProblem(level.soft, w, h) ??
    wheelsProblem(level.wheels, w, h) ??
    railsProblem(level.rails, w, h);
  if (bad) return bad;
  const { water, up } = level;
  const items = [...level.items.join("")];
  const count = (chars: string) =>
    items.filter((c) => chars.includes(c)).length;
  for (const [chars, most, reason] of TOTALS)
    if (count(chars) > most) return reason;
  if (count("S") !== count("F")) return "flag-count";
  if (PLATES.some((c) => count(c) !== Math.min(1, count(c.toUpperCase()))))
    return "plate-without-lift";
  // Each is there just when something in the room needs it.
  if (count(VALVES) > 0 ? !isWhole(water, 0, MAX_WATER) : water !== undefined)
    return "bad-water";
  if (count("PQ") > 0 ? !isWhole(up, 1, MAX_UP) : up !== undefined)
    return "bad-up";
  const hall = hallOf(level);
  const { floor, boxes, pairs, starts, taps } = hall;
  const ground = groundProblem(hall, level.ground.join(""));
  if (ground) return ground;
  if (boxes.some(({ z }) => z > MAX_FOOT)) return "box-too-high";
  const lifts = pairs.flatMap((pair) => pair.lifts);
  if (lifts.some((cell) => floor[cell] + hall.up > MAX_LIFTED))
    return "lift-too-high";
  if (starts.some((cell) => floor[cell] < hall.water))
    return "start-under-water";
  if (taps.length > MAX_TAPS) return "too-many-taps";
  return mixProblem(level);
}

// ---- a position ---------------------------------------------------------

/**
 * `walkers`: in the order of the level, `z` being the height of their feet, or
 * of the floor for one whom a fan holds up (see `heightOf`). `boxes`: as in the
 * hall. `up`: the box in the bubble, or -1. `floor`: how high each cell is now,
 * with soft ground, turntables and lifts as they are. `turns`: how often each
 * turntable was turned since the start, never cut down to under four. `gone`:
 * whether each block is at its other end; `raised`: whether the lifts of each
 * pair are up; `left`: the cells of the gems not taken yet. `at`: the cell of a
 * walker who is alone.
 */
export type State = {
  walkers: readonly Boxed[];
  boxes: readonly Box[];
  up: number;
  floor: readonly number[];
  turns: readonly number[];
  gone: readonly boolean[];
  raised: readonly boolean[];
  water: number;
  left: readonly number[];
} & ({ at: number } | { at?: undefined });

const withWalkers = (s: State, walkers: readonly Boxed[]): State =>
  walkers.length === 1
    ? { ...s, walkers, at: walkers[0].cell }
    : { ...s, walkers };

/** How high one would stand on `cell`, or swim; `but` leaves one piece out. */
function topIn(
  { floor, water, boxes, walkers }: State,
  cell: number,
  but?: Boxed,
): number {
  let top = Math.max(floor[cell], water);
  for (const b of boxes)
    if (b.cell === cell && b !== but) top = Math.max(top, b.z + 1);
  for (const o of walkers)
    if (o.cell === cell && o !== but) top = Math.max(top, o.z + 1);
  return top;
}

/** Whether a walker is on the floor itself, and dry: things work only so. */
const isOnFloor = ({ floor, water }: State, { cell, z }: Boxed): boolean =>
  z === floor[cell] && water <= z;

/** Whether a fan holds the walker up. */
const isAloft = ({ fans }: Hall, s: State, walker: Boxed): boolean =>
  fans.includes(walker.cell) && isOnFloor(s, walker);

/** How high a walker is, in the air of a fan too. */
export const heightOf = (hall: Hall, s: State, walker: Boxed): number =>
  walker.z + (isAloft(hall, s, walker) ? LIFT : 0);

/** Whether `cell` has a thing on it that no crate and no metal may cover. */
const isSign = ({ items }: Hall, { left }: State, cell: number): boolean =>
  SIGNS.includes(items[cell]) || left.includes(cell);

const isMetal = (piece: Boxed | Box) =>
  "kind" in piece && METAL.includes(piece.kind);
const isBlock = (piece: Boxed | Box) => "kind" in piece && piece.kind === "R";

/** Whether nothing stands on box `n`, walkers aside. */
const isFree = ({ boxes }: State, n: number): boolean =>
  !boxes.some((b) => b.cell === boxes[n].cell && b.z > boxes[n].z);

/** Everything on what is under it, in the order in which it is stacked. */
function settled(s: State): State {
  const { boxes, walkers, water, up } = s;
  const tops = [...s.floor];
  const all: (Boxed | Box)[] = [...boxes, ...walkers];
  let isSame = true;
  for (const i of [...all.keys()].sort((a, b) => all[a].z - all[b].z)) {
    const piece = all[i];
    let z = tops[piece.cell];
    if (!isMetal(piece)) z = Math.max(z, water);
    if (i === up) z = Math.max(z, piece.z);
    if (isBlock(piece)) z = piece.z;
    tops[piece.cell] = Math.max(tops[piece.cell], z + 1);
    if (z === piece.z) continue;
    all[i] = { ...piece, z };
    isSame = false;
  }
  if (isSame) return s;
  const next = { ...s, boxes: all.slice(0, boxes.length) as Box[] };
  return withWalkers(next, all.slice(boxes.length));
}

/** Whether something touches the plate. */
const isPressed = (s: State, { plate }: Pair): boolean =>
  s.walkers.some((o) => o.cell === plate && o.z === s.floor[plate]) ||
  s.boxes.some(
    (b, n) =>
      b.cell === plate && b.z === s.floor[plate] && n !== s.up && !isBlock(b),
  );

/** The lifts as the plates say, with all that stands on them. */
function lifted({ pairs, up }: Hall, s: State): State {
  const raised = pairs.map((pair) => isPressed(s, pair));
  if (raised.every((is, n) => is === s.raised[n])) return s;
  const floor = [...s.floor];
  for (const [n, { lifts }] of pairs.entries()) {
    if (raised[n] === s.raised[n]) continue;
    for (const cell of lifts) floor[cell] += raised[n] ? up : -up;
  }
  return settled({ ...s, floor, raised });
}

/** Without the gems that somebody stands on. */
function taken(s: State): State {
  if (s.left.length === 0) return s;
  const left = s.left.filter(
    (gem) => !s.walkers.some((o) => o.cell === gem && isOnFloor(s, o)),
  );
  return left.length < s.left.length ? { ...s, left } : s;
}

/** How many flags have a walker on them. */
export const flagged = ({ flags }: Hall, s: State): number =>
  flags.filter((flag) =>
    s.walkers.some((o) => o.cell === flag && isOnFloor(s, o)),
  ).length;

// ---- a move -------------------------------------------------------------

/** The stops of pieces on their way, by the index of the piece. */
export type Flights = Readonly<Record<number, readonly Boxed[]>>;

/**
 * How a move goes. `landed`: the state before the lifts move and gems are taken,
 * the soft ground sunk and all at rest. `walkers`, `boxes`: who glides, is
 * thrown, flies to the magnet or goes along a rail, with every stop from where
 * it sets off to where it is in `landed`; a walker's are as `heightOf` tells.
 */
export type Trace = { landed: State; walkers: Flights; boxes: Flights };

/** `uses`: the mechanics that the move uses, each once. */
export type ComboMove = Move<State> & {
  uses: readonly Mechanic[];
  trace: Trace;
};

export type ComboGame = Omit<RoomGame<State>, "moves"> & {
  moves: (state: State) => readonly ComboMove[];
};

/** A step or a tap before anything comes to rest. */
type Act = {
  state: State;
  uses: Mechanic[];
  walkers: Record<number, Boxed[]>;
  boxes: Record<number, Boxed[]>;
};

/** A tap, or the magnet, that only sets some things to new places. */
const actOf = (state: State, mechanic: Mechanic): Act => ({
  state,
  uses: [mechanic],
  walkers: {},
  boxes: {},
});

/**
 * The stops of a glide from `start` on: a step lower with each cell, until
 * something meets one or a fan takes one along. Before something higher, and at
 * the edge of the board, one drops where one is. Null: there is no such glide.
 */
function glide(
  hall: Hall,
  s: State,
  walker: Boxed,
  start: Boxed,
  dir: Dir,
): Boxed[] | null {
  const stops = [start];
  let { cell, z } = start;
  for (;;) {
    const next = beside(hall, cell, dir);
    const isGap = next >= 0 && s.floor[next] === WELL;
    const top = next < 0 || isGap ? WELL : topIn(s, next, walker);
    if (!isGap && top > z)
      return stops.length > 1 && s.floor[cell] !== WELL ? stops : null;
    cell = next;
    z = isGap ? z - 1 : Math.max(z - 1, top);
    if (z < 0) return null;
    stops.push({ cell, z });
    const isCaught = hall.fans.includes(cell) && s.floor[cell] >= s.water;
    if (z === top || isCaught) return stops;
  }
}

/** The boxes after box `n` is pushed on, or null when it can't be. */
function pushed(hall: Hall, s: State, n: number, dir: Dir): Box[] | null {
  const { kind, cell: from, z: foot } = s.boxes[n];
  const cell = beside(hall, from, dir);
  if (!hall.pushed.includes(kind) || cell < 0 || isSign(hall, s, cell))
    return null;
  if (s.walkers.some((o) => o.cell === cell)) return null;
  const top = topIn(s, cell);
  if (top > foot) return null;
  const z = n === s.up ? foot : top;
  const was = kind === "C" ? { cell: from, z: foot } : null;
  return s.boxes.map((b, i) => (i === n ? { kind, cell, z, was } : b));
}

const put = (s: State, i: number, to: Boxed): State =>
  withWalkers(
    s,
    s.walkers.map((o, j) => (j === i ? to : o)),
  );

/** Walker `i` a step on by itself; whether it could go. */
function step(hall: Hall, act: Act, i: number, dir: Dir): boolean {
  const s = act.state;
  const walker = s.walkers[i];
  const cell = beside(hall, walker.cell, dir);
  if (cell < 0) return false;
  const start = { cell: walker.cell, z: heightOf(hall, s, walker) };
  const top = topIn(s, cell, walker);
  const isEdge = s.floor[cell] === WELL ? start.z >= 2 : top <= start.z - 2;
  if (hall.fans.length > 0 && (isEdge || isAloft(hall, s, walker))) {
    const stops = glide(hall, s, walker, start, dir);
    if (!stops) return false;
    const end = stops[stops.length - 1].cell;
    act.state = put(s, i, { cell: end, z: topIn(s, end, walker) });
    act.walkers[i] = stops;
    act.uses.push("wind");
    return true;
  }
  if (!canWalk(walker.z, top)) return false;
  const n =
    top > walker.z
      ? s.boxes.findIndex((b) => b.cell === cell && b.z === walker.z)
      : -1;
  const boxes = n < 0 ? null : pushed(hall, s, n, dir);
  if (boxes) {
    act.state = put({ ...s, boxes }, i, { cell, z: walker.z });
    if (boxes[n].kind === "B") act.uses.push("crate");
    return true;
  }
  // Up onto a head, also onto the one that has carried it so far.
  const isHead = (o: Boxed) => o.cell === cell && o.z === walker.z;
  if (top > walker.z && s.walkers.some(isHead)) {
    if (!hall.hasHeads) return false;
    act.uses.push("twins");
  }
  act.state = put(s, i, { cell, z: top });
  return true;
}

/** Walker `i`, who has come from `start`, as far as the springs throw it. */
function thrown(hall: Hall, act: Act, i: number, start: Boxed): void {
  const done: number[] = [];
  for (;;) {
    const s = act.state;
    const walker = s.walkers[i];
    const dir = hall.springs[walker.cell];
    if (!dir || done.includes(walker.cell) || !isOnFloor(s, walker)) return;
    done.push(walker.cell);
    const cell = beside(hall, walker.cell, dir);
    if (cell < 0) return;
    const to = { cell, z: topIn(s, cell, walker) };
    if (to.z > walker.z + THROW) return;
    const stops = act.walkers[i] ?? [start];
    act.walkers[i] = stops;
    const last = stops[stops.length - 1];
    if (last.cell !== walker.cell || last.z !== walker.z) stops.push(walker);
    stops.push(to);
    act.state = put(s, i, to);
    act.uses.push("spring");
  }
}

/** One press of a step key, or null when nobody can go. */
function walk(hall: Hall, s: State, dir: Dir): Act | null {
  const act: Act = { state: s, uses: [], walkers: {}, boxes: {} };
  const along = (cell: number) => {
    const [x, y] = [cell % hall.w, Math.floor(cell / hall.w)];
    return { U: -y, D: y, L: -x, R: x }[dir];
  };
  const order = [...s.walkers.keys()].sort((i, j) => {
    const [a, b] = [s.walkers[i], s.walkers[j]];
    return along(b.cell) - along(a.cell) || a.z - b.z;
  });
  let hasGone = false;
  for (const i of order) {
    const walker = s.walkers[i];
    const start = { cell: walker.cell, z: heightOf(hall, act.state, walker) };
    const isWorn =
      hall.soft.includes(walker.cell) &&
      walker.z > 0 &&
      walker.z === act.state.floor[walker.cell];
    if (!step(hall, act, i, dir)) continue;
    hasGone = true;
    if (isWorn) {
      const floor = [...act.state.floor];
      floor[walker.cell]--;
      act.state = { ...act.state, floor };
      act.uses.push("sink");
    }
    thrown(hall, act, i, start);
  }
  return hasGone ? act : null;
}

/** The bubble of crate `n` comes, and the last one pops; or its own pops. */
function bubble(_: Hall, s: State, n: number): Act | null {
  const { up, boxes } = s;
  if (!isFree(s, n) || (up >= 0 && !isFree(s, up))) return null;
  if (up === n) return actOf({ ...s, up: -1 }, "bubble");
  const { cell } = boxes[n];
  const next = {
    ...s,
    up: n,
    boxes: boxes.map((b, i) => (i === n ? { ...b, z: b.z + 1 } : b)),
  };
  const walkers = s.walkers.map((o) =>
    o.cell === cell ? { cell, z: o.z + 1 } : o,
  );
  return actOf(withWalkers(next, walkers), "bubble");
}

/** Crate `n` goes back, with who stands on it. */
function rewind(hall: Hall, s: State, n: number): Act | null {
  const { was, cell, z } = s.boxes[n];
  if (!was || !isFree(s, n) || isSign(hall, s, was.cell)) return null;
  if (s.walkers.some((o) => o.cell === was.cell)) return null;
  if (topIn(s, was.cell) !== was.z) return null;
  const boxes = s.boxes.map((b, i) =>
    i === n ? { ...b, ...was, was: null } : b,
  );
  const walkers = s.walkers.map((o) =>
    o.cell === cell ? { cell: was.cell, z: o.z - z + was.z } : o,
  );
  return actOf(withWalkers({ ...s, boxes }, walkers), "rewind");
}

/** What is stacked on box `block` without a gap, from below. */
function loadOf({ boxes, walkers }: State, block: Box): (Boxed | Box)[] {
  const load: (Boxed | Box)[] = [];
  const all = [...boxes, ...walkers];
  for (let z = block.z + 1; ; z++) {
    const next = all.find(
      (p) => p.cell === block.cell && p.z === z && !isBlock(p),
    );
    if (!next) return load;
    load.push(next);
  }
}

/** The block on rail `n` goes to its other end, with all that is on it. */
function ride(hall: Hall, s: State, n: number): Act | null {
  const me = hall.boxes.length - hall.rails.length + n;
  const block = s.boxes[me];
  const load = loadOf(s, block);
  const { stops } = hall.rails[n];
  const way = s.gone[n] ? [...stops].reverse() : [...stops];
  const isRide = load.length > 0;
  const isOther = (p: Boxed) => p !== block && !load.includes(p);
  if (s.walkers.some((o) => o.cell === block.cell && isOther(o))) return null;
  for (const { cell, z } of way.slice(1)) {
    const inCell = (p: Boxed) => p.cell === cell && isOther(p);
    if (s.walkers.some(inCell)) return null;
    // Blocks pass over and under each other, but none over a load.
    if (
      s.boxes.some(
        (b) => inCell(b) && (!isBlock(b) || b.z === z || (isRide && b.z > z)),
      )
    )
      return null;
  }
  const ways = new Map<Boxed, Boxed[]>([[block, way]]);
  let feet = way.map(({ z }) => z);
  for (const piece of load) {
    // Down into the water the block goes without what floats.
    const least = isMetal(piece) ? 0 : s.water;
    feet = feet.map((z) => Math.max(z + 1, least));
    const heights = feet;
    ways.set(
      piece,
      way.map(({ cell }, i) => ({ cell, z: heights[i] })),
    );
  }
  const act = actOf(s, "rails");
  const boxes = s.boxes.map((b, i) => {
    const flight = ways.get(b);
    if (!flight) return b;
    act.boxes[i] = flight;
    const to = flight[flight.length - 1];
    return { ...b, ...to, was: to.cell === b.cell ? b.was : null };
  });
  const walkers = s.walkers.map((o, i) => {
    const flight = ways.get(o);
    if (!flight) return o;
    act.walkers[i] = flight;
    return flight[flight.length - 1];
  });
  const gone = s.gone.map((is, i) => (i === n ? !is : is));
  act.state = withWalkers({ ...s, gone, boxes }, walkers);
  return act;
}

/** Turntable `n` a quarter on, with everything on its arms. */
function turn(hall: Hall, s: State, n: number): Act {
  const wheel = hall.wheels[n];
  const turns = s.turns.map((t, i) => (i === n ? t + 1 : t));
  const floor = turnedFloor(s.floor, wheel, turns[n]);
  const next = (cell: number) => wheel.arms[(wheel.arms.indexOf(cell) + 1) % 4];
  const isOn = ({ cell }: Boxed) => wheel.arms.includes(cell);
  const boxes = s.boxes.map((b) =>
    isOn(b) ? { ...b, cell: next(b.cell), was: null } : b,
  );
  const walkers = s.walkers.map((o) =>
    isOn(o) ? { cell: next(o.cell), z: o.z } : o,
  );
  return actOf(withWalkers({ ...s, turns, floor, boxes }, walkers), "wheel");
}

/** The valve on `cell` sets the water, turned by who stands on it. */
function valve({ items }: Hall, s: State, cell: number): Act | null {
  const water = Number(items[cell]);
  return water !== s.water &&
    s.walkers.some((o) => o.cell === cell && isOnFloor(s, o))
    ? actOf({ ...s, water }, "water")
    : null;
}

const TAPS: Record<Tapped, (hall: Hall, s: State, n: number) => Act | null> = {
  bubble,
  rewind,
  rails: ride,
  wheel: turn,
  water: valve,
};

/** The letters that use the magnet, by the way it points. */
export const FORCE = { U: "u", D: "d", L: "l", R: "r" } as const;

/**
 * The magnet pointed `dir`: the first block on the walker's level comes to the
 * cell beside the walker, or goes away until something stops it. It flies level
 * and drops at the end.
 */
function pull(hall: Hall, s: State, dir: Dir): Act | null {
  const walker = s.walkers[0];
  const { z } = walker;
  const beyond = (cell: number) => beside(hall, cell, dir);
  let cell = beyond(walker.cell);
  const crossed: Boxed[] = [];
  while (cell >= 0 && topIn(s, cell) <= z) {
    crossed.push({ cell, z });
    cell = beyond(cell);
  }
  const n = s.boxes.findIndex(
    (b) => b.cell === cell && b.z === z && isMetal(b),
  );
  if (n < 0 || topIn(s, cell) !== z + 1) return null;
  const stops = [{ cell, z }];
  if (s.boxes[n].kind === "+") {
    if (crossed.length === 0 || isSign(hall, s, crossed[0].cell)) return null;
    stops.push(...crossed.reverse());
  } else {
    let to = beyond(cell);
    while (to >= 0 && !isSign(hall, s, to) && topIn(s, to) <= z) {
      stops.push({ cell: to, z });
      to = beyond(to);
    }
    if (stops.length === 1) return null;
  }
  const end = stops[stops.length - 1];
  const boxes = s.boxes.map((b, i) => (i === n ? { ...b, ...end } : b));
  const act = actOf({ ...s, boxes }, "magnet");
  act.boxes[n] = stops;
  return act;
}

/** Ends each way where its piece has come to rest. */
function closed(
  flights: Record<number, Boxed[]>,
  heightNow: (n: number) => number,
): void {
  for (const [n, stops] of Object.entries(flights)) {
    const { cell, z } = stops[stops.length - 1];
    const now = heightNow(Number(n));
    if (now !== z) stops.push({ cell, z: now });
  }
}

/** The move of an act: all comes to rest, the lifts move, gems are taken. */
function moveOfAct(hall: Hall, s: State, letter: string, act: Act): ComboMove {
  const { uses, walkers, boxes } = act;
  const landed = settled(act.state);
  closed(walkers, (n) => heightOf(hall, landed, landed.walkers[n]));
  closed(boxes, (n) => landed.boxes[n].z);
  const state = taken(lifted(hall, landed));
  if (state.raised.some((is, n) => is && !s.raised[n])) uses.push("lift");
  // A flag gets something done only once every gem is taken.
  const isGoal =
    state.left.length < s.left.length ||
    (state.left.length === 0 && flagged(hall, state) > flagged(hall, s));
  return {
    letter,
    state,
    isUse: uses.length > 0,
    isGoal,
    uses: uses.filter((m, i) => uses.indexOf(m) === i),
    trace: { landed, walkers, boxes },
  };
}

// ---- the game -----------------------------------------------------------

/** The game; `off`: the mechanic that is left out, for `idle`. */
export function gameOf(room: Hall, off?: Mechanic): ComboGame {
  const hall = off ? { ...room, ...OFF[off](room) } : room;
  const { boxes, taps, flags } = hall;
  const kindOf = (kind: string) =>
    boxes.flatMap((b, n) => (b.kind === kind ? [n] : []));
  // A digit names its crate; of the others one is as good as the next.
  const alike = ["B", "+", "-"].map(kindOf);
  const [bubbles, backs] = ["O", "C"].map(kindOf);
  const hasBacks = taps.some((tap) => tap.mechanic === "rewind");
  const hasSprings = Object.keys(hall.springs).length > 0;
  const place = ({ cell, z }: Boxed) => cell * 16 + z + 1;
  const sorted = (all: readonly Boxed[]) =>
    all.length > 1 ? all.map(place).sort((a, b) => a - b) : all.map(place);
  const start = {
    boxes,
    up: -1,
    floor: hall.floor,
    turns: hall.wheels.map(() => 0),
    gone: hall.rails.map(() => false),
    raised: hall.pairs.map(() => false),
    water: hall.water,
    left: hall.gems,
    walkers: [],
  };
  const walkers = hall.starts.map((cell) => ({ cell, z: hall.floor[cell] }));
  return {
    start: settled(withWalkers(start, walkers)),
    // Who is who tells only which of two side by side goes first, and that only
    // where a spring throws one into the other's way.
    // One character for each number, and as many of them for every state but for
    // the gems at the end. Where the plates and lifts are follows from the rest.
    key: (s) =>
      String.fromCharCode(
        ...(hasSprings ? s.walkers.map(place) : sorted(s.walkers)),
        ...alike.flatMap((all) => sorted(all.map((n) => s.boxes[n]))),
        ...bubbles.map((n) => place(s.boxes[n])),
        ...backs.flatMap((n) => {
          const { was } = s.boxes[n];
          return [place(s.boxes[n]), hasBacks && was ? place(was) : 0];
        }),
        ...s.gone.map(Number),
        ...s.turns.map((t) => t % 4),
        ...hall.soft.map((cell) => s.floor[cell]),
        s.up + 1,
        s.water,
        ...s.left,
      ),
    moves: (s) => {
      const all: ComboMove[] = [];
      const add = (letter: string, act: Act | null) => {
        if (act) all.push(moveOfAct(hall, s, letter, act));
      };
      for (const dir of DIRS) add(dir, walk(hall, s, dir));
      for (const { letter, mechanic, n } of taps)
        add(letter, TAPS[mechanic](hall, s, n));
      if (hall.hasMagnet)
        for (const dir of DIRS) add(FORCE[dir], pull(hall, s, dir));
      return all;
    },
    isWon: (s) => s.left.length === 0 && flagged(hall, s) === flags.length,
  };
}
