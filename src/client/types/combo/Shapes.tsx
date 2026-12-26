import type { ComponentChildren } from "preact";
import { BASE, cellBox, project, type View } from "../../../core/iso.ts";
import {
  BOX_INSET,
  type Boxed,
  DIRS,
  topOf as heightIn,
  WELL,
} from "../../../core/room.ts";
import {
  type Box,
  gameOf,
  type Hall,
  heightOf,
  LIFT,
  MAX_WATER,
  type Mechanic,
  type State,
} from "../../../core/types/combo-sim.ts";
import { facesOf } from "../../board/faces.ts";
import type { IsoItem } from "../../board/IsoPicture";
import {
  moveMs,
  QUARTER_MS,
  riseMs,
  type Spot as Shift,
  viaMs,
} from "../../board/isoTurn.ts";
import { bubbleRound, bubbleShadeOn, Signs } from "../../board/parts/bubble";
import { heldSigns, liftOn, plateOn } from "../../board/parts/lift";
import { arrowOn, MAGNET, metalOn, Reach } from "../../board/parts/magnet";
import {
  Flash,
  railBlockOn,
  railOn,
  railShadeOn,
  targetsOf,
} from "../../board/parts/rails";
import { BackArrows, BackSigns, copyOn } from "../../board/parts/rewind";
import { softOn } from "../../board/parts/sink";
import { Plate } from "../../board/parts/spring";
import {
  SUNK_HIGH,
  surfaceOn,
  valveOn,
  valveWheelOn,
  waterOn,
} from "../../board/parts/water";
import { wheelOn } from "../../board/parts/wheel";
import {
  airOn,
  FOLDED,
  fanOn,
  Glides,
  Passing,
  Wings,
} from "../../board/parts/wind";
import {
  blockOn,
  crateOn,
  flagOn,
  gemOn,
  Planks,
  PushArrow,
  sidesOf,
  Waterline,
  walkerOn,
} from "../../board/RoomPieces";
import { DELTA, type Dir } from "../../board/steps.ts";
import {
  aimOf,
  behindOf,
  blockAt,
  boxId,
  boxUnder,
  boxWay,
  type Came,
  crateLetter,
  dirTo,
  flightsIn,
  footOf,
  forceOf,
  glidesOf,
  hasGone,
  hasWater,
  heldBy,
  inWay,
  isAfloat,
  isDry,
  isStep,
  landsOf,
  letterOf,
  letterOn,
  liftedBy,
  nextOf,
  pushOf,
  railUnder,
  restOf,
  sentOf,
  stopsOf,
  topAt,
  under,
  viaOf,
  walkerWay,
  wheelAt,
} from "./logic.ts";

// The boxes of a Challenge Rooms board, for the view and the guide: each
// mechanic's own pieces, and the walker as all of them carry it.
//
// The names of the items are the same in every position of a room, or the clock
// would jump there. What comes and goes is always handed in: see `hidden`.

/** How far a thing leans that can't do what it is asked, in cells or steps. */
const LEAN = { block: 0.16, held: 0.12, back: 0.1, metal: 0.14 };
/** The room round a spring's plate in its cell, and how high it lies. */
const PLATE_ROOM = 0.14;
const PLATE_HIGH = 0.07;
/** The room round what takes the tap where a glide ends. */
const LAND_ROOM = 0.1;

type Spot = readonly [x: number, y: number, z: number];

const spot = ({ w }: Hall, cell: number, z: number): Spot => [
  cell % w,
  Math.floor(cell / w),
  z,
];

/** An item that is not there now: under the floor, where it hides nothing. */
const hidden = ({ id, box }: IsoItem): IsoItem => ({
  id,
  box: { ...box, z0: -BASE, z1: -BASE },
  ghost: true,
});

/** Whether a fan holds the walker up. */
const isOverFan = (hall: Hall, state: State): boolean =>
  state.walkers.some((o) => heightOf(hall, state, o) > o.z);

/** The highest point ever drawn: a walker over a fan, on a crate or on the
 * other's head, or the flag. */
export function topOf(hall: Hall): number {
  const { floor, wheels, rails, fans, pairs, boxes, taps, starts } = hall;
  const highest = Math.max(
    ...[...floor, ...wheels.flatMap((w) => w.highs)].filter((z) => z !== WELL),
    ...rails.flatMap(({ stops }) => stops.map(({ z }) => z + 1)),
    ...pairs.flatMap(({ lifts }) =>
      lifts.map((cell) => (floor[cell] ?? 0) + hall.up),
    ),
    ...(hasWater(hall) ? [MAX_WATER] : []),
  );
  const over = fans.map((cell) => (floor[cell] ?? 0) + LIFT);
  const top = Math.max(highest, ...over) + 1.45;
  // One step up in a bubble it can be pushed onto what is as high.
  const hasBubble = taps.some(({ mechanic }) => mechanic === "bubble");
  const crate = boxes.length === rails.length ? 0 : hasBubble ? 2 : 1;
  return Math.max(top, highest + crate + starts.length);
}

type Look = {
  /** The way the walker looks, or each of them. */
  dir: Dir | readonly Dir[];
  /** The play up to here: it turns the wheels of the valves. */
  moves?: string;
  /** A refused move. */
  bump?: { letter: string; n: number } | null;
  /** The move that led here, to be flown. */
  came?: Came | null;
  /** When that was, if it may be drawn again later. */
  since?: number;
  /** Whether the air over the fans is left out. */
  isAirHidden?: boolean;
};

type Lean = { box: number; by: Shift };

const scaled = (by: number, { x, y, z }: Shift): Shift => ({
  x: by * x,
  y: by * y,
  z: by * z,
});

/** From one cell to another, both on the board. */
const between = ({ w }: Hall, from: number, to: number): Shift => ({
  x: (to % w) - (from % w),
  y: Math.floor(to / w) - Math.floor(from / w),
  z: 0,
});

const toward = (dir: Dir, by: number): Shift =>
  scaled(by, { x: DELTA[dir][0], y: DELTA[dir][1], z: 0 });

/** What leans when thing `n` of a mechanic can't be used, and how far. */
const LEANS: Partial<
  Record<Mechanic, (hall: Hall, state: State, n: number) => Lean>
> = {
  rails: (hall, { gone }, n) => {
    const { x, y, z } = nextOf(hall, n, gone[n] === true);
    const way = { x: Math.sign(x), y: Math.sign(y), z: Math.sign(z) };
    return { box: blockAt(hall, n), by: scaled(LEAN.block, way) };
  },
  bubble: (_, state, n) => ({
    box: heldBy(state, n),
    by: { x: 0, y: 0, z: LEAN.held },
  }),
  rewind: (hall, { boxes }, n) => {
    const { cell, was } = boxes[n] as Box;
    const way = between(hall, cell, was?.cell ?? cell);
    return { box: n, by: scaled(LEAN.back, way) };
  },
};

/** The box that a refused move makes lean, and how far; null: none. */
function leanOf(hall: Hall, state: State, letter: string): Lean | null {
  const tap = hall.taps.find((one) => one.letter === letter);
  if (tap) return LEANS[tap.mechanic]?.(hall, state, tap.n) ?? null;
  const { cell: at = 0 } = state.walkers[0] ?? {};
  // Metal behind another piece leans to the walker, whatever its kind.
  const behind = behindOf(letter);
  const back = dirTo(hall.w, state.boxes[behind]?.cell ?? at, at);
  if (back) return { box: behind, by: toward(back, LEAN.metal) };
  const force = forceOf(letter);
  if (!force) return null;
  const { n: box } = aimOf(hall, state, force);
  const isPulled = state.boxes[box]?.kind === "+";
  return { box, by: toward(force, isPulled ? -LEAN.metal : LEAN.metal) };
}

const walkerId = ({ walkers }: State, i: number): string =>
  walkers.length > 1 ? `walker ${i}` : "walker";

/** All that a piece can go up and down with: what is lower in its cell. */
const liftsOf = (hall: Hall, state: State, { cell, z }: Boxed): string[] => [
  ...state.boxes.flatMap((b, n) =>
    b.cell === cell && b.z < z ? [boxId(hall, n)] : [],
  ),
  ...state.walkers.flatMap((o, i) =>
    o.cell === cell && o.z < z ? [walkerId(state, i)] : [],
  ),
  ...(hall.pairs.some(({ lifts }) => lifts.includes(cell))
    ? [`lift ${cell}`]
    : []),
  ...(hasWater(hall) ? ["surface"] : []),
];

/**
 * What a piece shares with what is under it: the lean and the way of a block on
 * a rail, undone as well, and the turn of a turntable. `n`: its index if it is a
 * box. `on`: what goes up and down under it.
 */
function borneOf(
  hall: Hall,
  state: State,
  { bump }: Look,
  piece: Boxed,
  n?: number,
): Pick<IsoItem, "via" | "on" | "nudge" | "turn"> {
  const { cell } = piece;
  const box = boxUnder(state, footOf(state, piece));
  const rail = railUnder(hall, state, piece);
  const lean = bump && leanOf(hall, state, bump.letter);
  const leaning = [n ?? box, rail < 0 ? -1 : blockAt(hall, rail)];
  const at = wheelAt(hall, cell);
  const wheel = hall.wheels[at];
  return {
    via: rail < 0 ? undefined : [nextOf(hall, rail, state.gone[rail] === true)],
    on: liftsOf(hall, state, piece),
    nudge:
      bump && lean && lean.box >= 0 && leaning.includes(lean.box)
        ? { ...lean.by, n: bump.n }
        : undefined,
    turn: wheel && {
      id: `wheel ${at}`,
      x: (wheel.cell % hall.w) + 0.5,
      y: Math.floor(wheel.cell / hall.w) + 0.5,
      quarters: state.turns[at] ?? 0,
    },
  };
}

/** The items that keep a block from starting: they flash. */
function hitsOf(hall: Hall, state: State, { bump }: Look): string[] {
  const tap = hall.taps.find(({ letter }) => letter === bump?.letter);
  return tap?.mechanic === "rails" ? inWay(hall, state, tap.n) : [];
}

/** An item that flashes on its last `faces`, once for each `n`. */
const flashing = (
  item: IsoItem,
  high: number,
  wide: number,
  faces: number,
  n = 0,
): IsoItem => ({
  ...item,
  deco: (at, by) => (
    <>
      {item.deco?.(at, by)}
      <Flash faces={facesOf(at, wide, high).slice(-faces)} n={n} />
    </>
  ),
});

/**
 * A bar or a post in a room with water: its part under the water and the one that
 * looks out of it are two items, so that the water covers the one and not the
 * other.
 */
const inWater = (hall: Hall, item: IsoItem): IsoItem[] =>
  hasWater(hall) && item.color
    ? [
        { ...item, cut: { at: "surface", isOver: false } },
        {
          ...item,
          id: `${item.id} over`,
          cut: { at: "surface", isOver: true },
        },
      ]
    : [item];

/** The floor with its plates and lifts, but for the cells of a turntable. */
function floorsOf(hall: Hall, state: State, look: Look): IsoItem[] {
  const { w, floor, soft, wheels, pairs } = hall;
  const { came, bump } = look;
  const isUnderWheel = (cell: number) =>
    wheels.some(
      (wheel) =>
        Math.abs((cell % w) - (wheel.cell % w)) < 2 &&
        Math.abs(Math.floor(cell / w) - Math.floor(wheel.cell / w)) < 2,
    );
  const hits = hitsOf(hall, state, look);
  return floor.flatMap((low, cell): IsoItem[] => {
    if (isUnderWheel(cell)) return [];
    const z = state.floor[cell] ?? 0;
    const plate = pairs.findIndex((pair) => pair.plate === cell);
    if (plate >= 0)
      return plateOn(spot(hall, cell, z), {
        pair: plate,
        isDown: state.raised[plate] === true,
        // A turntable has a button too.
        idOf: (part) => `${part === "button" ? "knob" : part} ${cell}`,
      });
    const lift = pairs.findIndex(({ lifts }) => lifts.includes(cell));
    if (lift >= 0)
      return liftOn(spot(hall, cell, low), {
        pair: lift,
        top: z,
        late: (came && liftedBy(came, cell)) || undefined,
        idOf: (part) => `${part} ${cell}`,
      }).flatMap((item) =>
        item.id === `post ${cell}` ? inWater(hall, item) : [item],
      );
    const on = soft.includes(cell) ? softOn : blockOn;
    const item = on(`cell ${cell}`, spot(hall, cell, z));
    return [
      hits.includes(item.id) ? flashing(item, BASE + z, 1, 1, bump?.n) : item,
    ];
  });
}

/** The water: how high it stands, for the clock, and what of it is in each cell. */
function watersOf(hall: Hall, state: State, look: Look): IsoItem[] {
  if (!hasWater(hall)) return [];
  const { water, boxes, floor } = state;
  const hits = hitsOf(hall, state, look);
  const sunk = boxes.flatMap((_, n) => {
    const id = boxId(hall, n);
    return id.startsWith("crate") ? [] : [id];
  });
  return [
    surfaceOn("surface", water),
    ...hall.floor.flatMap((low, cell): IsoItem[] => {
      const isSoft = hall.soft.includes(cell);
      if (low >= MAX_WATER && !isSoft) return [];
      // Under a lift that is up there is water too.
      const z = isSoft ? (floor[cell] ?? 0) : low;
      const item = waterOn(`water ${cell}`, spot(hall, cell, z), {
        top: Math.max(z, water),
        upTo: "surface",
        cell,
        above: [...sunk, `lift ${cell}`],
      });
      // One taps what looks out of it, not the water round that.
      const isOut = boxes.some(
        (b) => b.cell === cell && b.z < water && b.z + 1 >= water,
      );
      return [
        hits.includes(item.id)
          ? flashing(item, 0, 1, 1, look.bump?.n)
          : { ...item, ghost: isOut || isDry(state, cell) },
      ];
    }),
  ];
}

/** The rails, their blocks, and where a tap on a rail sends one. */
function railsOf(hall: Hall, state: State, look: Look): IsoItem[] {
  const { w, rails, floor } = hall;
  const isSent = sentOf(hall, state);
  return rails.flatMap((rail, n): IsoItem[] => {
    const isGone = state.gone[n] === true;
    const me = blockAt(hall, n);
    const { cell, z } = state.boxes[me] ?? { cell: 0, z: 0 };
    const next = nextOf(hall, n, isGone);
    const block = railBlockOn(`block ${n}`, spot(hall, cell, z), {
      next,
      isGone,
      digit: Number(letterOf(hall, "rails", n)),
      // No two rails share a cell, so no block is ever in the way of another.
      flash: null,
      nudge: borneOf(hall, state, look, { cell, z }, me).nudge,
    });
    const low = floor[cell] ?? 0;
    const from = floor[cell + next.x + next.y * w] ?? low;
    // As many at one end as at the other.
    const targets = targetsOf(w, rail, isGone);
    const all = targetsOf(w, rail, false).map((_, i) => ({
      id: `send ${n} ${i}`,
      box: targets[i] ?? targets[0],
    })) as IsoItem[];
    return [
      railShadeOn(`shade ${n}`, spot(hall, cell, low), {
        x: next.x,
        y: next.y,
        z: from - low,
      }),
      ...railOn(
        `rail ${n}`,
        { w, ground: floor },
        rail,
        isSent[n] === true,
      ).flatMap((item) => inWater(hall, item)),
      block,
      ...all.map((item) =>
        isSent[n] ? overWater(hall, state, item) : hidden(item),
      ),
    ];
  });
}

/** What only takes taps lies on the water, not in it. */
const overWater = (hall: Hall, { water }: State, item: IsoItem): IsoItem => {
  const { z0, z1 } = item.box;
  if (!hasWater(hall)) return item;
  const box = { ...item.box, z0: Math.max(z0, water), z1: Math.max(z1, water) };
  return { ...item, box };
};

/** The four sides of a crate, which take a tap of their own while they are there. */
const sidesIf = (is: boolean, id: string, place: Spot): IsoItem[] =>
  sidesOf(id, place).map((side) => (is ? side : hidden(side)));

const WIDE = 1 - 2 * BOX_INSET;

/** Metal that is driven away is steel here: its usual color is near to wood. */
const STEEL =
  "color-mix(in oklab, var(--board-water) 38%, color-mix(in oklab, var(--board-ink) 66%, var(--board-cell)))";
const poleOf = (isPulled: boolean) => (isPulled ? undefined : STEEL);

/**
 * The loose boxes: metal, plain crates, and those with a use of their own, which
 * their sign tells. With them the shade of a crate for a bubble, always there,
 * for a crate that is not in the air covers it; the copy of a crate at its old
 * place; and the sides that use a crate whose top is a step.
 */
function boxesOf(hall: Hall, state: State, look: Look): IsoItem[] {
  const { bump, came, since } = look;
  const hits = hitsOf(hall, state, look);
  const legal = gameOf(hall)
    .moves(state)
    .map(({ letter }) => letter);
  const ground = [under(hall, state)].flat();

  return state.boxes.slice(0, blockAt(hall, 0)).flatMap((box, n) => {
    const { kind, cell, z, was } = box;
    const id = boxId(hall, n);
    const place = spot(hall, cell, z);
    const way = came ? boxWay(hall, came, n) : undefined;
    const borne = borneOf(hall, state, look, box, n);
    const moved = { ...borne, via: way?.via ?? borne.via, late: way?.late };
    const isUp = n === state.up;
    const pair = hall.pairs.findIndex(({ plate }) => plate === cell);
    const isHeld = pair >= 0 && !isUp && z === state.floor[cell];
    const letter = crateLetter(hall, n);
    const digit = Number(letter);
    const isUsable = letter !== undefined && legal.includes(letter);
    const isTop = isStep(hall, state, id);
    const push = pushOf(hall, state, n);
    const hasTop = !isTop && !ground.includes(id);

    const metal = metalOn(id, place, {
      isPulled: kind === "+",
      pole: poleOf(kind === "+"),
    });
    const isMetal = id.startsWith("metal");
    const item: IsoItem = {
      ...(isMetal ? metal : crateOn(id, place)),
      ...moved,
      deco: (at, by) => (
        <>
          {isMetal ? metal.deco?.(at, by) : <Planks at={at} />}
          {/* Pale while it can't be used, but always there: it tells the kind. */}
          {letter && (
            <g opacity={isUsable ? undefined : 0.65}>
              {kind === "O" ? (
                <Signs at={at} digit={digit} isUp={isUp} hasTop={hasTop} />
              ) : (
                <BackSigns at={at} digit={digit} hasTop={hasTop} />
              )}
            </g>
          )}
          {!isMetal && isAfloat(state, box) && <Waterline at={at} />}
          {isHeld && heldSigns(at, pair, kind !== "B")}
          {push && <PushArrow at={at} dir={push} />}
          {isUp && bubbleRound(at)}
        </>
      ),
    };
    const drawn = hits.includes(id)
      ? flashing(item, 1, WIDE, 3, bump?.n)
      : item;
    if (letter === undefined) return [drawn];

    const sides = sidesIf(
      isTop && (kind === "O" || isUsable),
      `side ${n}`,
      place,
    );
    if (kind === "O") {
      const rest = restOf(state, n);
      const landed = came?.move.trace.landed;
      return [
        {
          ...bubbleShadeOn(`fall ${n}`, spot(hall, cell, rest)),
          via: rest === z ? moved.via : undefined,
          on: moved.on,
          late: (landed && rest - restOf(landed, n)) || undefined,
          turn: moved.turn,
        },
        drawn,
        ...sides,
      ];
    }
    const old = was ?? box;
    const back = spot(hall, old.cell, old.z);
    const isIn =
      state.walkers.some((o) => o.cell === old.cell) ||
      topAt(state, old.cell) !== old.z;
    const copy = copyOn(`copy ${n}`, back, { isIn, isFree: isUsable });
    return [
      was
        ? {
            ...copy,
            // Its name stays, so it comes by itself: a new push is a new copy.
            onCome: undefined,
            deco: (at, by) => (
              <Passing
                key={`${old.cell} ${old.z}`}
                way="in"
                frame={{ opacity: 0 }}
                ms={160}
                wait={120}
                since={since}
              >
                {copy.deco?.(at, by)}
              </Passing>
            ),
          }
        : hidden(copy),
      drawn,
      ...sides,
      ...sidesIf(
        was !== null && isUsable && isStep(hall, state, `copy ${n}`),
        `back ${n}`,
        back,
      ),
    ];
  });
}

const BACK = { U: "D", D: "U", L: "R", R: "L" } as const;

/** The arrows of the ways metal can fly now, as many at all times. */
function arrowsOf(hall: Hall, state: State): IsoItem[] {
  const flights = flightsIn(gameOf(hall).moves(state));
  return DIRS.flatMap((dir, way) => {
    const flight = flights.find((f) => f.dir === dir);
    const { n = -1, z = 0, lane = [] } = flight ?? {};
    const isIn = state.boxes[n]?.kind === "+";
    const long = dir === "L" || dir === "R" ? hall.w : hall.h;
    return Array.from({ length: long - 1 }, (_, i) => {
      const cell = lane[i];
      const place = spot(hall, cell ?? 0, z);
      const to = isIn ? BACK[dir] : dir;
      const arrow = arrowOn(`fly ${way} ${i}`, place, to, isIn, poleOf(isIn));
      if (cell === undefined) return hidden(arrow);
      // A tap on the cell beside the walker is a step.
      return { ...arrow, ghost: isIn && i === lane.length - 1 };
    });
  });
}

const wheelsOf = (hall: Hall, { turns }: State): IsoItem[] =>
  hall.wheels.flatMap(({ cell, middle, highs }, n) =>
    wheelOn({
      x: cell % hall.w,
      y: Math.floor(cell / hall.w),
      middle,
      highs,
      quarters: turns[n] ?? 0,
      digit: Number(letterOf(hall, "wheel", n)),
      idOf: (part, arm) => {
        // A lift has a plate too.
        const kind = part === "plate" ? "disc" : part;
        return arm === undefined ? `${kind} ${n}` : `${kind} ${n} ${arm}`;
      },
    }),
  );

/** A plate that lies on the floor: flat, so that the walker stands on it. */
const springsOf = (hall: Hall, { floor }: State): IsoItem[] =>
  Object.entries(hall.springs).map(([cell, dir]) => {
    const [x, y, z] = spot(hall, Number(cell), floor[Number(cell)] ?? 0);
    return {
      id: `spring ${cell}`,
      box: cellBox(x, y, z, z, PLATE_ROOM),
      ghost: true,
      deco: (at) => (
        <Plate at={at} mid={0.5 - PLATE_ROOM} high={PLATE_HIGH} dir={dir} />
      ),
    };
  });

/** Under water a fan stands still. */
const fansOf = (hall: Hall, state: State, look: Look): IsoItem[] =>
  hall.fans.flatMap((cell) => {
    const place = spot(hall, cell, state.floor[cell] ?? 0);
    const air = airOn(`air ${cell}`, place, LIFT);
    const isBlowing = isDry(state, cell);
    return [
      fanOn(`fan ${cell}`, place, !isBlowing),
      look.isAirHidden || !isBlowing ? hidden(air) : air,
    ];
  });

/** The valves with their wheels; a wheel takes a tap only next to a walker. */
function valvesOf(hall: Hall, state: State, { moves = "" }: Look): IsoItem[] {
  const legal = gameOf(hall)
    .moves(state)
    .map(({ letter }) => letter);
  return hall.taps.flatMap(({ letter, mechanic, n: cell }) => {
    if (mechanic !== "water") return [];
    const place = spot(hall, cell, state.floor[cell] ?? 0);
    const isUp = isDry(state, cell);
    const isBeside = state.walkers.some((o) => {
      const { x, y } = between(hall, cell, o.cell);
      return Math.abs(x) < 2 && Math.abs(y) < 2;
    });
    const wheel = valveWheelOn(`handle ${cell}`, place);
    return [
      valveOn(`valve ${cell}`, place, {
        level: Number(hall.items[cell]),
        isUp,
        isNear: legal.includes(letter),
        turn: 60 * (moves.split(letter).length - 1),
      }),
      isUp && isBeside ? wheel : hidden(wheel),
    ];
  });
}

/** Where a tap means the glide that ends there, not a turn of what it ends on. */
const landsOn = (hall: Hall, state: State): IsoItem[] =>
  landsOf(hall, state).map((end, i) => {
    const [x, y, z] = spot(hall, end?.cell ?? 0, end?.z ?? 0);
    const item = { id: `land ${i}`, box: cellBox(x, y, z, z, LAND_ROOM) };
    return end ? item : hidden(item);
  });

/** Every gem; one that is taken in flight stays until the walker is there. */
function gemsOf(
  hall: Hall,
  { floor, left }: State,
  { came, since }: Look,
  /** For each cell, when a walker comes there. */
  landedOn: (cell: number) => number,
): IsoItem[] {
  return hall.gems.map((cell) => {
    const gem = gemOn(`gem ${cell}`, spot(hall, cell, floor[cell] ?? 0));
    if (left.includes(cell)) return gem;
    const landed = landedOn(cell);
    if (!landed || !came?.before.left.includes(cell)) return hidden(gem);
    return {
      ...gem,
      ghost: true,
      deco: (at, by) => (
        <Passing
          since={since}
          way="out"
          frame={{ opacity: 0 }}
          ms={120}
          wait={landed}
        >
          {gem.deco?.(at, by)}
        </Passing>
      ),
    };
  });
}

/** Open over a fan and in a glide; they fold once the walker has `landed`. */
function wingsOf(
  hall: Hall,
  state: State,
  { came, since }: Look,
  landed: number,
): ComponentChildren {
  const isAloft = isOverFan(hall, state);
  const isFlown = came?.move.uses.includes("wind") === true;
  if (!isAloft && !isFlown) return null;
  // Off a fan they are open already.
  const wasOpen = came != null && isOverFan(hall, came.before);
  const opened = (what: ComponentChildren) =>
    wasOpen ? (
      what
    ) : (
      <Passing
        way="in"
        frame={FOLDED}
        ms={160}
        wait={isAloft ? 90 : 0}
        since={since}
      >
        {what}
      </Passing>
    );
  if (isAloft) return <g key="open">{opened(<Wings />)}</g>;
  const way = [came?.before, state].map((s) => s?.walkers[0]?.cell);
  return (
    <g key={way.join(" ")}>
      {opened(
        <Passing way="out" frame={FOLDED} ms={160} wait={landed} since={since}>
          <Wings ms={landed + 160} />
        </Passing>,
      )}
    </g>
  );
}

/** How long walker `i` flies in the move that led here, or 0 (ms). */
function landedAt(hall: Hall, { came }: Look, i: number): number {
  const stops = came ? stopsOf(hall, came, i) : null;
  return stops ? viaMs(viaOf(stops)) : 0;
}

/**
 * The lean of walker `i`: at a refused step, or one on which only the other went,
 * and at a valve that does not turn, of who stands on it or else of both.
 */
function bumpOf(hall: Hall, state: State, look: Look, i: number, dir: Dir) {
  const { bump, came, moves = "", since } = look;
  if (!bump) {
    const isHeld = came && came.move.letter in DELTA && !hasGone(came, i);
    return isHeld ? { dir, n: moves.length, since } : null;
  }
  const { letter, n } = bump;
  if (letter in DELTA) return { dir: letter as Dir, n };
  const tap = hall.taps.find((one) => one.letter === letter);
  if (tap?.mechanic !== "water") return null;
  const isOn = (o?: Boxed) => o?.cell === tap.n;
  return isOn(state.walkers[i]) || !state.walkers.some(isOn)
    ? { dir, n }
    : null;
}

function walkersOf(hall: Hall, state: State, look: Look): IsoItem[] {
  const { bump, came } = look;
  const dirs = [look.dir].flat();
  return state.walkers.map((me, i) => {
    const id = walkerId(state, i);
    const way = came ? walkerWay(hall, came, i) : undefined;
    const borne = borneOf(hall, state, look, me);
    const lean = bumpOf(hall, state, look, i, dirs[i] ?? dirs[0] ?? "D");
    const dir =
      lean?.dir ?? forceOf(bump?.letter ?? "") ?? dirs[i] ?? dirs[0] ?? "D";
    const item = walkerOn(spot(hall, me.cell, heightOf(hall, state, me)), {
      dir,
      bump: lean,
      behind: wingsOf(hall, state, look, landedAt(hall, look, i)),
      beside: hall.hasMagnet && MAGNET,
      isAloft: isOverFan(hall, state),
      isAfloat: footOf(state, me) === me && isAfloat(state, me),
    });
    return {
      ...item,
      ...borne,
      id,
      via: way?.via ?? borne.via,
      late: way?.late,
      // Whoever is alone takes a tap from RoomBoard.
      ghost: letterOn(hall, state, id) === undefined,
    };
  });
}

/** Everything on the board; one of a guide may do without a flag. */
export function itemsOf(hall: Hall, state: State, look: Look): IsoItem[] {
  const landedOn = (cell: number) =>
    Math.max(
      0,
      ...state.walkers.map((o, i) =>
        o.cell === cell ? landedAt(hall, look, i) : 0,
      ),
    );
  return [
    ...floorsOf(hall, state, look),
    ...watersOf(hall, state, look),
    ...wheelsOf(hall, state),
    ...railsOf(hall, state, look),
    ...boxesOf(hall, state, look),
    ...(hall.hasMagnet ? arrowsOf(hall, state) : []),
    ...springsOf(hall, state),
    ...fansOf(hall, state, look),
    ...(hall.fans.length ? landsOn(hall, state) : []),
    ...valvesOf(hall, state, look),
    ...gemsOf(hall, state, look, landedOn),
    ...hall.flags.map((cell) => ({
      ...flagOn(
        spot(hall, cell, state.floor[cell] ?? 0),
        isDry(state, cell) ? undefined : SUNK_HIGH.flag,
      ),
      id: `flag ${cell}`,
    })),
    ...walkersOf(hall, state, look),
  ];
}

/** How long a move takes that is more than a step, or 0 (ms). */
function msOf(hall: Hall, came: Came): number {
  const { state, uses } = came.move;
  const lifts = hall.pairs.flatMap((pair) => pair.lifts);
  const deep = state.water - came.before.water;
  return Math.max(
    moveMs(
      [
        ...state.walkers.map((_, i) => walkerWay(hall, came, i)),
        ...state.boxes.map((_, n) => boxWay(hall, came, n)),
        ...lifts.map((cell) => ({ late: liftedBy(came, cell) })),
      ],
      deep ? riseMs(deep) : 0,
    ),
    uses.includes("wheel") ? QUARTER_MS : 0,
  );
}

/**
 * Where each glide from the walker's place would go. They come once the move
 * that led there is over: the walker has landed and all else stands still.
 */
export function Ways({
  hall,
  state,
  came,
  view,
}: {
  hall: Hall;
  state: State;
  came?: Came | null;
  view: View;
}) {
  const ground = [...state.floor];
  const heights = ground.map((_, cell) =>
    heightIn({ ground }, state.boxes, cell),
  );
  return (
    <Glides
      room={{ ...hall, heights }}
      glides={glidesOf(hall, state)}
      view={view}
      wait={came ? msOf(hall, came) : 0}
    />
  );
}

/**
 * The arrows from the crates to their old places, pale while one has to stay.
 * One comes once the move that led there is over.
 */
export function WaysBack(props: {
  hall: Hall;
  state: State;
  came?: Came | null;
  since?: number;
  view: View;
}) {
  const { hall, state, came, since, view } = props;
  const legal = gameOf(hall)
    .moves(state)
    .map(({ letter }) => letter);
  return (
    <>
      {state.boxes.map(({ cell, z, was }, n) => {
        if (!was) return null;
        const key = [n, cell, z, was.cell].join(" ");
        const isOff = !legal.includes(crateLetter(hall, n) ?? "");
        return (
          <Passing
            key={key}
            way="in"
            frame={{ opacity: 0 }}
            ms={160}
            wait={came ? msOf(hall, came) : 0}
            since={since}
          >
            <BackArrows
              w={hall.w}
              backs={[{ key, from: { cell, z }, to: was, isOff }]}
              view={view}
            />
          </Passing>
        );
      })}
    </>
  );
}

/** How far the magnet reached for nothing: a line that fades. */
export function Beam({
  hall,
  state,
  bump,
  view,
}: {
  hall: Hall;
  state: State;
  bump: Look["bump"];
  view: View;
}) {
  const dir = forceOf(bump?.letter ?? "");
  const me = state.walkers[0];
  if (!bump || !dir || !me) return null;
  return (
    <Reach
      from={spot(hall, me.cell, me.z)}
      dir={dir}
      cells={aimOf(hall, state, dir).cells}
      n={bump.n}
      at={(x, y, z) => project(view, x, y, z)}
    />
  );
}
