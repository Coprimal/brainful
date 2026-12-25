import {
  type Allowed,
  type Boxed,
  beside,
  canWalk,
  DIRS,
  type Move,
  parseRoom,
  type Room,
  type RoomData,
  type RoomGame,
  roomProblem,
  topOf,
} from "../room.ts";

// The rules of On Rails, without zod so that the client shares them.
//
// One walks level, one step up, or down from any height, always on the highest
// thing in a cell. A block is one step high and stands at one end of its rail;
// its digit sends it to the other end, sideways or up, with whoever stands on
// it. It does not start when another block of its height is in its way, or the
// walker, at any height; nor with the walker on it when a block hangs anywhere
// above the way. A gem is taken by standing on it. Won on the flag with every
// gem.

export const MAX_GEMS = 2;
export const MAX_RAILS = 5;
/** The longest rail, in cells sideways or in steps up. */
export const MAX_LONG = 3;
export const MAX_RISE = 2;
/** The highest foot of a block, so that its top is never over 3. */
const MAX_FOOT = 2;

const ALLOWED: Allowed = { G: [0, MAX_GEMS] };

export const WAYS = [...DIRS, "^"] as const;
/** The way a block goes first: over the board as a step does, or `^` up. */
export type Way = (typeof WAYS)[number];

/** `x`, `y`, `z`: where the block starts, `z` being the height of its foot. */
export type RailPart = {
  x: number;
  y: number;
  z: number;
  dir: Way;
  len: number;
};

export type RailsData = RoomData & { rails: RailPart[] };

/** `stops`: every place of the block, from where it starts to the other end. */
export type Rail = { dir: Way; stops: Boxed[] };

/** `gems`: their cells. */
export type Yard = Room & { rails: Rail[]; gems: number[] };

/** `gone`: whether each block is at its other end; `left`: the gems' cells. */
export type State = {
  at: number;
  gone: readonly boolean[];
  left: readonly number[];
};

const isWhole = (v: unknown, least: number, most: number): v is number =>
  Number.isInteger(v) && (v as number) >= least && (v as number) <= most;

/** The places along a rail; it ends early where it leaves the board. */
function stopsOf(
  room: Pick<Room, "w" | "h">,
  { x, y, z, dir, len }: RailPart,
): Boxed[] {
  const stops = [{ cell: y * room.w + x, z }];
  for (let n = 1; n <= len; n++) {
    const { cell } = stops[n - 1] as Boxed;
    const next = dir === "^" ? cell : beside(room, cell, dir);
    if (next < 0) break;
    stops.push({ cell: next, z: dir === "^" ? z + n : z });
  }
  return stops;
}

function railProblem(rail: unknown, room: Room) {
  if (typeof rail !== "object" || rail === null) return "bad-rail";
  const { x, y, z, dir, len } = rail as Record<string, unknown>;
  if (!isWhole(x, 0, room.w - 1) || !isWhole(y, 0, room.h - 1)) {
    return "rail-off-board";
  }
  if (!isWhole(z, 0, MAX_FOOT)) return "bad-foot";
  if (!WAYS.some((way) => way === dir)) return "bad-way";
  if (!isWhole(len, 1, dir === "^" ? MAX_RISE : MAX_LONG)) return "bad-length";
  const stops = stopsOf(room, { x, y, z, dir: dir as Way, len });
  if (stops.length <= len) return "rail-off-board";
  for (const stop of stops) {
    if (stop.z > MAX_FOOT) return "too-high";
    if ((room.ground[stop.cell] ?? 0) > stop.z) return "rail-in-floor";
    if (["F", "G"].includes(room.items[stop.cell] as string)) {
      return "rail-over-item";
    }
  }
  return undefined;
}

/** Why `data` is no level, or undefined when it is one. Never throws. */
export function levelProblem(data: unknown): string | undefined {
  const problem = roomProblem(data, ALLOWED);
  if (problem) return problem;
  const { rails } = data as RailsData;
  if (!Array.isArray(rails) || rails.length < 1 || rails.length > MAX_RAILS) {
    return "rail-count";
  }
  const room = parseRoom(data, ALLOWED) as Room;
  const taken = new Set([room.start]);
  for (const rail of rails) {
    const bad = railProblem(rail, room);
    if (bad) return bad;
    const cell = rail.y * room.w + rail.x;
    if (taken.has(cell)) return "blocks-overlap";
    taken.add(cell);
  }
  return undefined;
}

/** A room with its rails and gems (a guide's need not be a level). */
export const yardOf = (room: Room, rails: readonly RailPart[]): Yard => ({
  ...room,
  gems: room.items.flatMap((c, i) => (c === "G" ? [i] : [])),
  rails: rails.map((rail) => ({ dir: rail.dir, stops: stopsOf(room, rail) })),
});

export function parseYard(data: unknown): Yard | null {
  if (levelProblem(data) !== undefined) return null;
  const room = parseRoom(data, ALLOWED);
  return room && yardOf(room, (data as RailsData).rails);
}

/** Where a block stands, `isGone` at its other end or at its first one. */
export const endOf = ({ stops }: Rail, isGone: boolean): Boxed =>
  stops[isGone ? stops.length - 1 : 0] as Boxed;

/** Where every block stands. */
export const blocksOf = ({ rails }: Yard, gone: readonly boolean[]): Boxed[] =>
  rails.map((rail, n) => endOf(rail, gone[n] === true));

/** The block one stands on in `cell`, or -1 on the floor. */
export function blockUnder(
  { ground }: Yard,
  blocks: readonly Boxed[],
  cell: number,
): number {
  const high = topOf({ ground }, blocks, cell);
  return blocks.findIndex((b) => b.cell === cell && b.z + 1 === high);
}

/** What keeps block `n` from starting: other blocks, and the walker. */
export function inWay(
  yard: Yard,
  { at, gone }: State,
  n: number,
): { blocks: number[]; isWalker: boolean } {
  const { stops } = yard.rails[n] as Rail;
  const all = blocksOf(yard, gone);
  const own = all[n] as Boxed;
  const isRide = blockUnder(yard, all, at) === n;
  return {
    blocks: all.flatMap((b, m) =>
      m !== n &&
      stops.some(
        (s) =>
          !(s.cell === own.cell && s.z === own.z) &&
          s.cell === b.cell &&
          (s.z === b.z || (isRide && b.z > s.z)),
      )
        ? [m]
        : [],
    ),
    isWalker: !isRide && stops.some((s) => s.cell === at),
  };
}

/** The game; `hasTaps: false` leaves the blocks where they are, for `idle`. */
export function gameOf(yard: Yard, hasTaps = true): RoomGame<State> {
  const { start, gems, rails, flag } = yard;
  return {
    start: { at: start, gone: rails.map(() => false), left: gems },
    key: (s) => `${s.at} ${s.gone.map(Number).join("")} ${s.left.join()}`,
    moves: (s) => {
      const blocks = blocksOf(yard, s.gone);
      const from = topOf(yard, blocks, s.at);
      const all: Move<State>[] = [];
      for (const letter of DIRS) {
        const at = beside(yard, s.at, letter);
        if (at < 0 || !canWalk(from, topOf(yard, blocks, at))) continue;
        const left = s.left.filter((gem) => gem !== at);
        const isGoal = left.length < s.left.length;
        all.push({
          letter,
          state: { ...s, at, left: isGoal ? left : s.left },
          isUse: false,
          isGoal,
        });
      }
      if (!hasTaps) return all;
      const under = blockUnder(yard, blocks, s.at);
      for (const [n, rail] of rails.entries()) {
        const stop = inWay(yard, s, n);
        if (stop.isWalker || stop.blocks.length > 0) continue;
        const gone = s.gone.map((is, m) => (m === n ? !is : is));
        const at = n === under ? endOf(rail, gone[n] === true).cell : s.at;
        all.push({
          letter: String(n + 1),
          state: { ...s, at, gone },
          isUse: true,
        });
      }
      return all;
    },
    isWon: (s) => s.at === flag && s.left.length === 0,
  };
}
