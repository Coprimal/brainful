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

// The rules of Bubbles, without zod so that the client shares them.
//
// One walks and pushes crates as in Step Up: a crate on one's own level is
// pushed when nothing behind it stands higher than its foot, else it is
// climbed; none goes onto the flag. A bubble lifts a crate by one step,
// wherever it is, and holds it at that height, also while it is pushed and with
// the player on top. The next tap pops it and the crate falls. There is one
// bubble: a new one pops the last. A crate with another above it takes none,
// and its bubble can't pop. Won on the flag.

export const MAX_CRATES = 3;
/** The highest floor a crate starts on. */
const MAX_FOOT = 2;

const ALLOWED: Allowed = { B: [1, MAX_CRATES] };

export type Loft = Room & { crates: Boxed[] };

/** `crates`: in the order of the level; `up`: the one in the bubble, or -1. */
export type State = { at: number; crates: readonly Boxed[]; up: number };

/** Why `data` is no level, or undefined when it is one. Never throws. */
export function levelProblem(data: unknown): string | undefined {
  const problem = roomProblem(data, ALLOWED);
  if (problem) return problem;
  const { crates } = loftOf(parseRoom(data, ALLOWED) as Room);
  return crates.some(({ z }) => z > MAX_FOOT) ? "crate-too-high" : undefined;
}

/** A room with its crates (a guide's need not be a level). */
export const loftOf = (room: Room): Loft => ({
  ...room,
  crates: room.items.flatMap((c, cell) =>
    c === "B" ? { cell, z: room.ground[cell] ?? 0 } : [],
  ),
});

export function parseLoft(data: unknown): Loft | null {
  if (levelProblem(data) !== undefined) return null;
  const room = parseRoom(data, ALLOWED);
  return room && loftOf(room);
}

/** The crate one stands on in `cell`, or -1 on the floor. */
export function crateUnder(
  loft: Pick<Loft, "ground">,
  crates: readonly Boxed[],
  cell: number,
): number {
  const high = topOf(loft, crates, cell);
  return crates.findIndex((c) => c.cell === cell && c.z + 1 === high);
}

const put = (crates: readonly Boxed[], n: number, to: Boxed) =>
  crates.map((c, i) => (i === n ? to : c));

/** The state after the bubble of crate `n` comes or pops, or null. */
export function toggle(loft: Loft, state: State, n: number): State | null {
  const { crates, up } = state;
  const crate = crates[n];
  const isFree = (i: number) =>
    crateUnder(loft, crates, crates[i]?.cell ?? -1) === i;
  if (!crate || !isFree(n) || (up >= 0 && !isFree(up))) return null;
  let next = crates;
  const last = crates[up];
  if (last) {
    const others = crates.filter((_, i) => i !== up);
    const z = topOf(loft, others, last.cell);
    next = put(crates, up, { cell: last.cell, z });
  }
  if (n === up) return { ...state, crates: next, up: -1 };
  next = put(next, n, { cell: crate.cell, z: crate.z + 1 });
  return { ...state, crates: next, up: n };
}

/** A step, with the crate it pushes; null when it is refused. */
function step(loft: Loft, state: State, dir: (typeof DIRS)[number]) {
  const { crates, up } = state;
  const at = beside(loft, state.at, dir);
  if (at < 0) return null;
  const from = topOf(loft, crates, state.at);
  const high = topOf(loft, crates, at);
  if (!canWalk(from, high)) return null;
  const n = high > from ? crateUnder(loft, crates, at) : -1;
  const cell = n < 0 ? -1 : beside(loft, at, dir);
  if (cell < 0 || cell === loft.flag) return { ...state, at };
  const floor = topOf(loft, crates, cell);
  if (floor > from) return { ...state, at };
  const z = n === up ? from : floor;
  return { at, crates: put(crates, n, { cell, z }), up };
}

/** The game; `hasForce: false` has no bubbles, for `idle`. */
export function gameOf(loft: Loft, hasForce = true): RoomGame<State> {
  return {
    start: { at: loft.start, crates: loft.crates, up: -1 },
    // A digit names its crate, so two crates never stand for each other.
    key: ({ at, crates, up }) =>
      `${at} ${up} ${crates.map((c) => c.cell * 16 + c.z).join()}`,
    moves: (s) => {
      const all: Move<State>[] = [];
      for (const letter of DIRS) {
        const state = step(loft, s, letter);
        if (state) all.push({ letter, state, isUse: false });
      }
      if (!hasForce) return all;
      for (const n of s.crates.keys()) {
        const state = toggle(loft, s, n);
        if (state) all.push({ letter: String(n + 1), state, isUse: true });
      }
      return all;
    },
    isWon: (s) => s.at === loft.flag,
  };
}
