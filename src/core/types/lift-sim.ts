import {
  type Allowed,
  type Boxed,
  beside,
  canWalk,
  DIRS,
  type Move,
  parseRoom,
  type Room,
  type RoomGame,
  roomProblem,
  topOf,
} from "../room.ts";

// The rules of Lifts, without zod so that the client shares them.
//
// One walks and pushes crates as in Step Up: a crate on one's own level is
// pushed when nothing behind it stands higher than its foot, else it is
// climbed; none goes onto the flag. While something stands on a plate, a crate
// or the player, the lifts of its color are up by the level's `up`, with all
// that stands on them. A step is taken with the heights as they are; the lifts
// move after it. Won on the flag.

export const MAX_CRATES = 3;
export const MAX_LIFTS = 3;
/** The highest floor a crate starts on. */
const MAX_FOOT = 2;
/** The highest place of a lift. */
const MAX_LIFTED = 3;

/** Small letters are plates, capital ones the lifts of the same color. */
export const COLORS = ["p", "q"] as const;

const ALLOWED: Allowed = {
  B: [1, MAX_CRATES],
  p: [1, 1],
  P: [1, MAX_LIFTS],
  q: [0, 1],
  Q: [0, MAX_LIFTS - 1],
};

export type LiftData = { ground: string[]; items: string[]; up: number };

/** One color: its plate and its lifts (cells). */
export type Pair = { plate: number; lifts: readonly number[] };

export type Hall = Room & {
  up: number;
  pairs: readonly Pair[];
  crates: Boxed[];
};

/** `crates`: in the order of the level, `z` with the lifts as they are now. */
export type State = { at: number; crates: readonly Boxed[] };

/** Why `data` is no level, or undefined when it is one. Never throws. */
export function levelProblem(data: unknown): string | undefined {
  const problem = roomProblem(data, ALLOWED);
  if (problem) return problem;
  const { up } = data as LiftData;
  if (up !== 1 && up !== 2) return "bad-up";
  const hall = hallOf(parseRoom(data, ALLOWED) as Room, up);
  const all = hall.pairs.flatMap(({ lifts }) => lifts);
  if (hall.items.includes("q") !== hall.items.includes("Q")) {
    return "plate-without-lift";
  }
  if (all.length > MAX_LIFTS) return "too-many-lifts";
  if (all.some((c) => (hall.ground[c] ?? 0) + up > MAX_LIFTED)) {
    return "lift-too-high";
  }
  return hall.crates.some(({ z }) => z > MAX_FOOT)
    ? "crate-too-high"
    : undefined;
}

const cellsOf = (room: Room, item: string) =>
  room.items.flatMap((c, cell) => (c === item ? [cell] : []));

/** A room with its plates and lifts (a guide's need not be a level). */
export const hallOf = (room: Room, up: number): Hall => ({
  ...room,
  up,
  pairs: COLORS.flatMap((color) =>
    cellsOf(room, color).map((plate) => ({
      plate,
      lifts: cellsOf(room, color.toUpperCase()),
    })),
  ),
  crates: cellsOf(room, "B").map((cell) => ({
    cell,
    z: room.ground[cell] ?? 0,
  })),
});

export function parseHall(data: unknown): Hall | null {
  if (levelProblem(data) !== undefined) return null;
  const room = parseRoom(data, ALLOWED);
  return room && hallOf(room, (data as LiftData).up);
}

/** Whether something stands on the plate of a pair. */
export const isPressed = ({ plate }: Pair, { at, crates }: State): boolean =>
  at === plate || crates.some(({ cell }) => cell === plate);

/** The floor as it is now: the lifts whose plate is pressed are up. */
export function floorOf(hall: Hall, state: State): number[] {
  const { ground, pairs, up } = hall;
  const raised = pairs.flatMap((pair) =>
    isPressed(pair, state) ? pair.lifts : [],
  );
  return ground.map((z, cell) => (raised.includes(cell) ? z + up : z));
}

/** The crate one stands on in `cell`, or -1 on the floor. */
export function crateUnder(
  ground: number[],
  crates: readonly Boxed[],
  cell: number,
): number {
  const high = topOf({ ground }, crates, cell);
  return crates.findIndex((c) => c.cell === cell && c.z + 1 === high);
}

/** How high one stands on `cell` now. */
export const heightIn = (hall: Hall, state: State, cell: number): number =>
  topOf({ ground: floorOf(hall, state) }, state.crates, cell);

/** A step with the crate it pushes, the lifts not yet moved; null: refused. */
function step(
  hall: Hall,
  ground: number[],
  { at: from, crates }: State,
  dir: (typeof DIRS)[number],
): State | null {
  const at = beside(hall, from, dir);
  if (at < 0) return null;
  const top = (cell: number) => topOf({ ground }, crates, cell);
  const high = top(from);
  if (!canWalk(high, top(at))) return null;
  const n = top(at) > high ? crateUnder(ground, crates, at) : -1;
  const cell = n < 0 ? -1 : beside(hall, at, dir);
  if (cell < 0 || cell === hall.flag) return { at, crates };
  const z = top(cell);
  if (z > high) return { at, crates };
  return { at, crates: crates.map((c, i) => (i === n ? { cell, z } : c)) };
}

/** The crates taken along by the floors that moved. */
const carried = (
  crates: readonly Boxed[],
  was: readonly number[],
  is: readonly number[],
): readonly Boxed[] =>
  crates.some(({ cell }) => was[cell] !== is[cell])
    ? crates.map(({ cell, z }) => ({
        cell,
        z: z + (is[cell] ?? 0) - (was[cell] ?? 0),
      }))
    : crates;

/** The game; `hasForce: false`: the plates do nothing, for `idle`. */
export function gameOf(hall: Hall, hasForce = true): RoomGame<State> {
  const floor = (state: State) =>
    hasForce ? floorOf(hall, state) : hall.ground;
  return {
    start: { at: hall.start, crates: hall.crates },
    // One crate is as good as another, and the heights follow from the cells.
    key: ({ at, crates }) =>
      `${at} ${crates
        .map((c) => c.cell)
        .sort((a, b) => a - b)
        .join()}`,
    moves: (s) => {
      const ground = floor(s);
      const all: Move<State>[] = [];
      for (const letter of DIRS) {
        const next = step(hall, ground, s, letter);
        if (!next) continue;
        const crates = carried(next.crates, ground, floor(next));
        const isUse =
          hasForce &&
          hall.pairs.some((p) => !isPressed(p, s) && isPressed(p, next));
        all.push({ letter, state: { at: next.at, crates }, isUse });
      }
      return all;
    },
    isWon: (s) => s.at === hall.flag,
  };
}
