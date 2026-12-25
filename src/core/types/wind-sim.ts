import type { Dir } from "../iso.ts";
import {
  type Allowed,
  beside,
  canWalk,
  DIRS,
  type Move,
  parseRoom,
  type Room,
  type RoomGame,
  roomProblem,
} from "../room.ts";

// The rules of Glide, without zod so that the client shares them.
//
// On foot one walks level, a step up or a step down. Off an edge two steps high
// or more one glides straight on, a step lower with each cell, until a floor
// meets one; before a floor that is higher, and at the edge of the board, one
// drops where one is. A fan catches whoever comes to its cell and holds them
// LIFT steps over its floor; from there every way is a glide. A gem is taken by
// coming to rest on it. Won on the flag with every gem.

/** How far over its floor a fan holds the walker. */
export const LIFT = 3;
export const MAX_FANS = 3;
export const MAX_GEMS = 3;

const ALLOWED: Allowed = { W: [1, MAX_FANS], G: [0, MAX_GEMS] };

/** `fans`, `gems`: their cells. */
export type Cliff = Room & { fans: number[]; gems: number[] };

/** `left`: the cells of the gems not taken yet. */
export type State = { at: number; left: readonly number[] };

/** Why `data` is no level, or undefined when it is one. Never throws. */
export const levelProblem = (data: unknown): string | undefined =>
  roomProblem(data, ALLOWED);

/** The same with its fans and gems, for a room made by hand (the guide). */
export const cliffOf = (room: Room): Cliff => ({
  ...room,
  fans: room.items.flatMap((c, i) => (c === "W" ? [i] : [])),
  gems: room.items.flatMap((c, i) => (c === "G" ? [i] : [])),
});

export function parseCliff(data: unknown): Cliff | null {
  const room = parseRoom(data, ALLOWED);
  return room && cliffOf(room);
}

const floorOf = ({ ground }: Cliff, cell: number) => ground[cell] ?? 0;

export const isFan = ({ fans }: Cliff, cell: number): boolean =>
  fans.includes(cell);

/** How high one is on `cell`: on its floor, or in the air of its fan. */
export const heightOf = (cliff: Cliff, cell: number): number =>
  floorOf(cliff, cell) + (isFan(cliff, cell) ? LIFT : 0);

/** A cell on a way through the air and how high one is over it. */
export type Stop = { cell: number; z: number };

/**
 * The glide from `at` towards `dir`: the cells it goes over, the last one twice
 * when one drops there or a fan takes one along. Null: no glide that way, the
 * step is one on foot or none at all.
 */
export function glideOf(cliff: Cliff, at: number, dir: Dir): Stop[] | null {
  let z = heightOf(cliff, at);
  const first = beside(cliff, at, dir);
  if (first < 0) return null;
  if (!isFan(cliff, at) && floorOf(cliff, first) > z - 2) return null;
  const way: Stop[] = [];
  for (let cell = at; ; ) {
    const next = beside(cliff, cell, dir);
    const isEnd = next < 0 || floorOf(cliff, next) > z;
    if (isEnd && cell === at) return null;
    if (!isEnd) {
      cell = next;
      z = Math.max(z - 1, floorOf(cliff, cell));
      way.push({ cell, z });
    }
    if (isEnd || isFan(cliff, cell) || z === floorOf(cliff, cell)) {
      const rest = heightOf(cliff, cell);
      if (rest !== z) way.push({ cell, z: rest });
      return way;
    }
  }
}

/** Takes the gem it stands on. */
const take = (s: State): State =>
  s.left.includes(s.at) ? { ...s, left: s.left.filter((g) => g !== s.at) } : s;

/**
 * The game; `hasAir: false` leaves out fans and wings, for `idle`: down is then
 * a step from any height.
 */
export function gameOf(cliff: Cliff, hasAir = true): RoomGame<State> {
  return {
    start: { at: cliff.start, left: cliff.gems },
    key: (s) => `${s.at} ${s.left.join()}`,
    moves: (s) =>
      DIRS.flatMap((letter): Move<State>[] => {
        const way = hasAir ? glideOf(cliff, s.at, letter) : null;
        const onFoot = beside(cliff, s.at, letter);
        const isStep =
          onFoot >= 0 &&
          canWalk(floorOf(cliff, s.at), floorOf(cliff, onFoot)) &&
          !(hasAir && isFan(cliff, s.at));
        const to = way?.at(-1)?.cell ?? (isStep ? onFoot : -1);
        if (to < 0) return [];
        const state = take({ ...s, at: to });
        const isGoal = state.left.length < s.left.length;
        return [{ letter, state, isUse: way !== null, isGoal }];
      }),
    isWon: (s) => s.at === cliff.flag && s.left.length === 0,
  };
}
