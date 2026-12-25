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

// The rules of Magnet, without zod so that the client shares them.
//
// One walks level, one step up, or down from any height, always on the highest
// thing in a cell. A metal block is one step high and too heavy to push:
// walking into one climbs it. The magnet reaches along a row or column to the
// first block that stands as high as the player does; anything higher on the
// way stops it. A `+` block comes to the cell beside the player, a `-` block
// goes away until something higher, the flag or the edge stops it. It flies
// level and drops where it stops. One with another on it stays, and none comes
// down on the flag. Won on the flag.

export const MAX_BLOCKS = 3;
/** The highest floor a block starts on, so that its top is never over 3. */
const MAX_FOOT = 2;

const ALLOWED: Allowed = { "+": [0, MAX_BLOCKS], "-": [0, MAX_BLOCKS] };

/** `isPulled`: for each block, whether it comes or goes away. */
export type Hall = Room & { isPulled: boolean[]; blocks: Boxed[] };

/** `blocks`: in the order of the level, each on something. */
export type State = { at: number; blocks: readonly Boxed[] };

/** The letters that use the magnet, by the way it points. */
export const FORCE = { U: "u", D: "d", L: "l", R: "r" } as const;

/** Why `data` is no level, or undefined when it is one. Never throws. */
export function levelProblem(data: unknown): string | undefined {
  const problem = roomProblem(data, ALLOWED);
  if (problem) return problem;
  const { ground, isPulled, blocks } = hallOf(parseRoom(data, ALLOWED) as Room);
  if (isPulled.length < 1 || isPulled.length > MAX_BLOCKS) return "block-count";
  return blocks.some(({ cell }) => (ground[cell] ?? 0) > MAX_FOOT)
    ? "block-too-high"
    : undefined;
}

/** A room with its blocks (a guide's need not be a level). */
export function hallOf(room: Room): Hall {
  const cells = room.items.flatMap((c, i) => (c === "+" || c === "-" ? i : []));
  return {
    ...room,
    isPulled: cells.map((i) => room.items[i] === "+"),
    blocks: cells.map((cell) => ({ cell, z: room.ground[cell] ?? 0 })),
  };
}

export function parseHall(data: unknown): Hall | null {
  if (levelProblem(data) !== undefined) return null;
  const room = parseRoom(data, ALLOWED);
  return room && hallOf(room);
}

/** The block one stands on in `cell`, or -1 on the floor. */
export function blockUnder(
  hall: Pick<Hall, "ground">,
  blocks: readonly Boxed[],
  cell: number,
): number {
  const high = topOf(hall, blocks, cell);
  return blocks.findIndex((b) => b.cell === cell && b.z + 1 === high);
}

/**
 * The magnet pointed `dir`: the cells it crosses up to block `n`, which is -1
 * when it finds none; `lane`: the cells the block would fly over, the last one
 * being where it stops. No lane: it can't move.
 */
export function reachOf(
  hall: Hall,
  { at, blocks }: State,
  dir: (typeof DIRS)[number],
): { n: number; cells: number[]; lane: number[] } {
  const high = (cell: number) => topOf(hall, blocks, cell);
  const level = high(at);
  const cells: number[] = [];
  let cell = beside(hall, at, dir);
  for (; cell >= 0; cell = beside(hall, cell, dir)) {
    const n = blocks.findIndex((b) => b.cell === cell && b.z === level);
    if (n >= 0) {
      if (high(cell) !== level + 1) return { n, cells, lane: [] };
      if (hall.isPulled[n]) {
        const isFree = cells.length > 0 && cells[0] !== hall.flag;
        return { n, cells, lane: isFree ? [...cells].reverse() : [] };
      }
      const lane: number[] = [];
      let to = beside(hall, cell, dir);
      while (to >= 0 && to !== hall.flag && high(to) <= level) {
        lane.push(to);
        to = beside(hall, to, dir);
      }
      return { n, cells, lane };
    }
    if (high(cell) > level) break;
    cells.push(cell);
  }
  return { n: -1, cells, lane: [] };
}

/** The game; `hasForce: false` leaves the blocks where they are, for `idle`. */
export function gameOf(hall: Hall, hasForce = true): RoomGame<State> {
  return {
    start: { at: hall.start, blocks: hall.blocks },
    // Two blocks of a kind may change places.
    key: ({ at, blocks }) => {
      const places = (isPulled: boolean) =>
        blocks
          .flatMap((b, n) =>
            hall.isPulled[n] === isPulled ? [b.cell * 4 + b.z] : [],
          )
          .sort((a, b) => a - b)
          .join();
      return `${at} ${places(true)} ${places(false)}`;
    },
    moves: (s) => {
      const from = topOf(hall, s.blocks, s.at);
      const all: Move<State>[] = [];
      for (const letter of DIRS) {
        const at = beside(hall, s.at, letter);
        if (at >= 0 && canWalk(from, topOf(hall, s.blocks, at)))
          all.push({ letter, state: { ...s, at }, isUse: false });
      }
      if (!hasForce) return all;
      for (const dir of DIRS) {
        const { n, lane } = reachOf(hall, s, dir);
        const cell = lane[lane.length - 1];
        if (cell === undefined) continue;
        const others = s.blocks.filter((_, m) => m !== n);
        const block = { cell, z: topOf(hall, others, cell) };
        const blocks = s.blocks.map((b, m) => (m === n ? block : b));
        all.push({ letter: FORCE[dir], state: { ...s, blocks }, isUse: true });
      }
      return all;
    },
    isWon: (s) => s.at === hall.flag,
  };
}
