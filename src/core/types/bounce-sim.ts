import type { Dir } from "../iso.ts";
import {
  type Allowed,
  beside,
  DIRS,
  parseRoom,
  type Room,
  type RoomData,
  roomProblem,
} from "../room.ts";

// The rules of Bounce, without zod so that the client shares them.
//
// The ball lies on a spring that stays where it is. A spring throws whatever
// lands on it one cell its way, JUMP steps over its floor at most. Every
// landing costs the ball one step of that height, which counts from the floor
// of the room: from high up it still gets far. A floor higher than that stops
// it, over the edge it is gone, and when it gets no higher than the floor it
// lies on, it stops as well. Won in the basket, with every gem touched on the
// way.

export const MAX_SPRINGS = 4;
export const MAX_GEMS = 3;
/** How high a spring throws, in steps. */
export const JUMP = 3;

const ALLOWED: Allowed = { G: [0, MAX_GEMS] };

export type BounceData = RoomData & { throw: Dir; springs: number };

/** `flag`: the basket; `gems`: their cells; `springs`: how many one may place. */
export type Yard = Room & { throw: Dir; springs: number; gems: number[] };

/** The springs one has placed. */
export type Springs = ReadonlyMap<number, Dir>;

/** Why `data` is no level, or undefined when it is one. Never throws. */
export function levelProblem(data: unknown): string | undefined {
  const problem = roomProblem(data, ALLOWED);
  if (problem) return problem;
  const { throw: way, springs } = data as Record<string, unknown>;
  if (!DIRS.some((d) => d === way)) return "bad-throw";
  if (
    !Number.isInteger(springs) ||
    (springs as number) < 1 ||
    (springs as number) > MAX_SPRINGS
  )
    return "bad-springs";
  const room = parseRoom(data, ALLOWED) as Room;
  return beside(room, room.start, way as Dir) < 0 ? "thrown-off" : undefined;
}

export function parseYard(data: unknown): Yard | null {
  if (levelProblem(data) !== undefined) return null;
  const room = parseRoom(data, ALLOWED);
  if (!room) return null;
  const { throw: way, springs } = data as BounceData;
  const gems = room.items.flatMap((c, i) => (c === "G" ? [i] : []));
  return { ...room, throw: way, springs, gems };
}

/** Whether a spring may stand on `cell`. */
export const isFree = ({ ground, start, flag }: Yard, cell: number) =>
  cell in ground && cell !== start && cell !== flag;

/** One leap of the ball, from one landing to the next. */
export type Hop = {
  from: number;
  /** Where it lands: `from` before a floor that is too high, -1 over the edge. */
  to: number;
  dir: Dir;
  /** How high it can get, counted from the floor of the room. */
  peak: number;
  /** How many steps it can still rise from where it lands. */
  rise: number;
};

/**
 * `short`: in the basket too early; `stop`: out of bounce; `wall`: the next
 * floor is too high; `loop`: it goes on like that for ever.
 */
export type End = "in" | "short" | "stop" | "wall" | "off" | "loop";

export type Run = { hops: Hop[]; end: End };

/** The whole way of the ball. */
export function run(yard: Yard, springs: Springs): Run {
  const { ground, start, flag, gems } = yard;
  const floor = (cell: number) => ground[cell] ?? 0;
  const left = new Set(gems);
  const hops: Hop[] = [];
  const seen = new Set<string>();
  let at = start;
  let dir = yard.throw;
  let peak = floor(start) + JUMP;
  for (;;) {
    const key = `${at} ${dir} ${peak}`;
    if (seen.has(key)) return { hops, end: "loop" };
    seen.add(key);
    const next = beside(yard, at, dir);
    if (next < 0) {
      hops.push({ from: at, to: -1, dir, peak, rise: 0 });
      return { hops, end: "off" };
    }
    if (floor(next) > peak) {
      hops.push({ from: at, to: at, dir, peak, rise: 0 });
      return { hops, end: "wall" };
    }
    const spring = next === start ? yard.throw : springs.get(next);
    const high = spring ? floor(next) + JUMP : Math.max(peak - 1, floor(next));
    const rise = next === flag ? 0 : high - floor(next);
    hops.push({ from: at, to: next, dir, peak, rise });
    left.delete(next);
    if (next === flag) return { hops, end: left.size === 0 ? "in" : "short" };
    if (rise === 0) return { hops, end: "stop" };
    at = next;
    peak = high;
    dir = spring ?? dir;
  }
}

/** The cells a spring could stand on, on the way of a run, in its order. */
export const placesOn = (yard: Yard, { hops }: Run): number[] => [
  ...new Set(hops.map(({ to }) => to).filter((to) => isFree(yard, to))),
];
