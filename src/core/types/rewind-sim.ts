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

// The rules of Rewind, without zod so that the client shares them.
//
// One walks and pushes crates as in Step Up: a crate on one's own level is
// pushed when nothing behind it stands higher than its foot, else it is
// climbed; none goes onto the flag. A crate remembers its last push. A tap
// sends it back to where that push took it from, up as well as down, with the
// player if they stand on it; then it has nothing left to remember. It stays
// while another crate stands on it, and while its old place is taken or is not
// as high as it was. Won on the flag.

export const MAX_CRATES = 2;
/** The highest floor a crate starts on. */
const MAX_FOOT = 2;

const ALLOWED: Allowed = { B: [1, MAX_CRATES] };

/** `was`: where its last push took it from, or null. */
export type Crate = Boxed & { was: Boxed | null };

export type Yard = Room & { crates: Crate[] };

/** `crates`: in the order of the level. */
export type State = { at: number; crates: readonly Crate[] };

/** Why `data` is no level, or undefined when it is one. Never throws. */
export function levelProblem(data: unknown): string | undefined {
  const problem = roomProblem(data, ALLOWED);
  if (problem) return problem;
  const { crates } = yardOf(parseRoom(data, ALLOWED) as Room);
  return crates.some(({ z }) => z > MAX_FOOT) ? "crate-too-high" : undefined;
}

/** A room with its crates (a guide's need not be a level). */
export const yardOf = (room: Room): Yard => ({
  ...room,
  crates: room.items.flatMap((c, cell) =>
    c === "B" ? { cell, z: room.ground[cell] ?? 0, was: null } : [],
  ),
});

export function parseYard(data: unknown): Yard | null {
  if (levelProblem(data) !== undefined) return null;
  const room = parseRoom(data, ALLOWED);
  return room && yardOf(room);
}

/** The crate one stands on in `cell`, or -1 on the floor. */
export function crateUnder(
  yard: Pick<Yard, "ground">,
  crates: readonly Boxed[],
  cell: number,
): number {
  const high = topOf(yard, crates, cell);
  return crates.findIndex((c) => c.cell === cell && c.z + 1 === high);
}

const put = (crates: readonly Crate[], n: number, to: Crate) =>
  crates.map((c, i) => (i === n ? to : c));

/** Why crate `n` stays where it is. */
export type Stay = "new" | "held" | "taken";

/** The state after crate `n` has gone back, or why it can't. */
export function rewind(yard: Yard, state: State, n: number): State | Stay {
  const { at, crates } = state;
  const crate = crates[n];
  if (!crate?.was) return "new";
  if (crateUnder(yard, crates, crate.cell) !== n) return "held";
  const { was } = crate;
  const others = crates.filter((_, i) => i !== n);
  if (at === was.cell || topOf(yard, others, was.cell) !== was.z)
    return "taken";
  return {
    at: at === crate.cell ? was.cell : at,
    crates: put(crates, n, { ...was, was: null }),
  };
}

/** A step, with the crate it pushes; null when it is refused. */
function step(yard: Yard, state: State, dir: (typeof DIRS)[number]) {
  const { crates } = state;
  const at = beside(yard, state.at, dir);
  if (at < 0) return null;
  const from = topOf(yard, crates, state.at);
  const high = topOf(yard, crates, at);
  if (!canWalk(from, high)) return null;
  const n = high > from ? crateUnder(yard, crates, at) : -1;
  const cell = n < 0 ? -1 : beside(yard, at, dir);
  if (cell < 0 || cell === yard.flag) return { ...state, at };
  const z = topOf(yard, crates, cell);
  if (z > from) return { ...state, at };
  const was = { cell: at, z: from };
  return { at, crates: put(crates, n, { cell, z, was }) };
}

/** The game; `hasForce: false`: no crate goes back, for `idle`. */
export function gameOf(yard: Yard, hasForce = true): RoomGame<State> {
  const place = (b: Boxed) => b.cell * 16 + b.z;
  return {
    start: { at: yard.start, crates: yard.crates },
    // A digit names its crate, so two crates never stand for each other.
    key: ({ at, crates }) =>
      `${at} ${crates
        .map((c) => `${place(c)}${hasForce && c.was ? `<${place(c.was)}` : ""}`)
        .join()}`,
    moves: (s) => {
      const all: Move<State>[] = [];
      for (const letter of DIRS) {
        const state = step(yard, s, letter);
        if (state) all.push({ letter, state, isUse: false });
      }
      if (!hasForce) return all;
      for (const n of s.crates.keys()) {
        const state = rewind(yard, s, n);
        if (typeof state !== "string")
          all.push({ letter: String(n + 1), state, isUse: true });
      }
      return all;
    },
    isWon: (s) => s.at === yard.flag,
  };
}
