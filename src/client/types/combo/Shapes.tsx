import type { ComponentChildren } from "preact";
import { BASE, cellBox, type View } from "../../../core/iso.ts";
import { topOf as heightIn, WELL } from "../../../core/room.ts";
import {
  type Hall,
  heightOf,
  LIFT,
  type State,
} from "../../../core/types/combo-sim.ts";
import { facesOf } from "../../board/faces.ts";
import type { IsoItem } from "../../board/IsoPicture";
import { QUARTER_MS, viaMs } from "../../board/isoTurn.ts";
import {
  Flash,
  railBlockOn,
  railOn,
  railShadeOn,
  targetsOf,
} from "../../board/parts/rails";
import { softOn } from "../../board/parts/sink";
import { Plate } from "../../board/parts/spring";
import { wheelOn } from "../../board/parts/wheel";
import {
  airOn,
  FOLDED,
  fanOn,
  Glides,
  Passing,
  Wings,
} from "../../board/parts/wind";
import { blockOn, flagOn, gemOn, walkerOn } from "../../board/RoomPieces";
import { DELTA, type Dir } from "../../board/steps.ts";
import {
  blockAt,
  type Came,
  glidesOf,
  landsOf,
  letterOf,
  nextOf,
  sentOf,
  stopsOf,
  under,
  viaOf,
  wheelAt,
} from "./logic.ts";

// The boxes of a Challenge Rooms board, for the view and the guide: each
// mechanic's own pieces, and the walker as all of them carry it.
//
// The names of the items are the same in every position of a room, or the clock
// would jump there. What comes and goes is always handed in: see `hidden`.

/** How far a block that can't start leans, in cells or steps. */
const LEAN = 0.16;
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

/** The highest point ever drawn: the walker over a fan, or the flag. */
export const topOf = ({ floor, wheels, rails, fans }: Hall): number =>
  Math.max(
    ...[...floor, ...wheels.flatMap((w) => w.highs)].filter((z) => z !== WELL),
    ...rails.flatMap(({ stops }) => stops.map(({ z }) => z + 1)),
    ...fans.map((cell) => (floor[cell] ?? 0) + LIFT),
  ) + 1.45;

type Look = {
  /** The way the walker looks. */
  dir: Dir;
  /** A refused move. */
  bump?: { letter: string; n: number } | null;
  /** The move that led here, to be flown. */
  came?: Came | null;
  /** When that was, if it may be drawn again later. */
  since?: number;
  /** Whether the air over the fans is left out. */
  isAirHidden?: boolean;
};

/** A block that can't start leans its way; what is on it leans with it. */
function nudgeOf(hall: Hall, { gone }: State, { bump }: Look, n: number) {
  if (!bump || letterOf(hall, "rails", n) !== bump.letter) return undefined;
  const { x, y, z } = nextOf(hall, n, gone[n] === true);
  const [dx, dy, dz] = [x, y, z].map((v) => LEAN * Math.sign(v)) as [
    number,
    number,
    number,
  ];
  return { x: dx, y: dy, z: dz, n: bump.n };
}

/** The floor, but for the cells of a turntable. */
function floorsOf(hall: Hall, state: State, look: Look): IsoItem[] {
  const { w, floor, soft, wheels, rails } = hall;
  const isUnderWheel = (cell: number) =>
    wheels.some(
      (wheel) =>
        Math.abs((cell % w) - (wheel.cell % w)) < 2 &&
        Math.abs(Math.floor(cell / w) - Math.floor(wheel.cell / w)) < 2,
    );
  const isStuck = rails.some((_, n) => nudgeOf(hall, state, look, n));
  return floor.flatMap((_, cell): IsoItem[] => {
    if (isUnderWheel(cell)) return [];
    const z = state.floor[cell] ?? 0;
    const on = soft.includes(cell) ? softOn : blockOn;
    const item = on(`cell ${cell}`, spot(hall, cell, z));
    // Who stands on the way of a block keeps it from starting.
    if (!isStuck || item.id !== under(hall, state)) return [item];
    const n = look.bump?.n ?? 0;
    return [
      {
        ...item,
        deco: (at) => <Flash faces={facesOf(at, 1, BASE + z).slice(2)} n={n} />,
      },
    ];
  });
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
      nudge: nudgeOf(hall, state, look, n),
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
      ...railOn(`rail ${n}`, { w, ground: floor }, rail, isSent[n] === true),
      block,
      ...all.map((item) => (isSent[n] ? item : hidden(item))),
    ];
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

const fansOf = (hall: Hall, { floor }: State, look: Look): IsoItem[] =>
  hall.fans.flatMap((cell) => {
    const place = spot(hall, cell, floor[cell] ?? 0);
    const air = airOn(`air ${cell}`, place, LIFT);
    return [
      fanOn(`fan ${cell}`, place, false),
      look.isAirHidden ? hidden(air) : air,
    ];
  });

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
  landed: number,
): IsoItem[] {
  return hall.gems.map((cell) => {
    const gem = gemOn(`gem ${cell}`, spot(hall, cell, floor[cell] ?? 0));
    if (left.includes(cell)) return gem;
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

/** Everything on the board; one of a guide may do without a flag. */
export function itemsOf(hall: Hall, state: State, look: Look): IsoItem[] {
  const { bump, came } = look;
  const me = state.walkers[0] ?? { cell: 0, z: 0 };
  const stops = came ? stopsOf(hall, came) : null;
  const via = stops ? viaOf(stops) : undefined;
  const landed = via ? viaMs(via) : 0;

  const rails = railsOf(hall, state, look);
  // Undone, a rider goes back with its block: the same way, and the same lean.
  const block = rails.find(({ id }) => id === under(hall, state));
  const on = wheelAt(hall, me.cell);
  const wheel = hall.wheels[on];
  const isStep = bump && bump.letter in DELTA;
  const dir = isStep ? (bump.letter as Dir) : look.dir;

  return [
    ...floorsOf(hall, state, look),
    ...wheelsOf(hall, state),
    ...rails,
    ...springsOf(hall, state),
    ...fansOf(hall, state, look),
    ...(hall.fans.length ? landsOn(hall, state) : []),
    ...gemsOf(hall, state, look, landed),
    ...hall.flags.map((cell) => ({
      ...flagOn(spot(hall, cell, state.floor[cell] ?? 0)),
      id: `flag ${cell}`,
    })),
    {
      ...walkerOn(spot(hall, me.cell, heightOf(hall, state, me)), {
        dir,
        bump: isStep ? { dir, n: bump.n } : null,
        behind: wingsOf(hall, state, look, landed),
        isAloft: isOverFan(hall, state),
      }),
      via: via ?? block?.via,
      nudge: block?.nudge,
      turn: wheel && {
        id: `wheel ${on}`,
        x: (wheel.cell % hall.w) + 0.5,
        y: Math.floor(wheel.cell / hall.w) + 0.5,
        quarters: state.turns[on] ?? 0,
      },
    },
  ];
}

/**
 * Where each glide from the walker's place would go. They come once the move
 * that led there is over: the walker has landed, the turntable stands still and
 * so does the block.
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
  const stops = came && stopsOf(hall, came);
  const isTurned = came?.move.uses.includes("wheel") === true;
  const sent = hall.rails.findIndex(
    (_, n) => came?.move.trace.boxes[blockAt(hall, n)],
  );
  const wait = Math.max(
    stops ? viaMs(viaOf(stops)) : 0,
    isTurned ? QUARTER_MS : 0,
    sent < 0 ? 0 : viaMs([nextOf(hall, sent, state.gone[sent] === true)]),
  );
  const ground = [...state.floor];
  const heights = ground.map((_, cell) =>
    heightIn({ ground }, state.boxes, cell),
  );
  return (
    <Glides
      room={{ ...hall, heights }}
      glides={glidesOf(hall, state)}
      view={view}
      wait={wait}
    />
  );
}
