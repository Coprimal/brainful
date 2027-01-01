// What the generators of rooms share: a room drawn at random, a walk in it, the
// turn of it that can be seen best, and small changes that make it harder. Each
// type brings its own game, effort and rules for what is fair.
import {
  beside,
  canWalk,
  DIRS,
  HINT_BUDGET,
  type Move,
  playSeen,
  type Room,
  type RoomGame,
  type Sight,
} from "../../src/core/room.ts";
import { TURNS, type Turn, turnRows } from "../../src/core/vary.ts";

export type Range = readonly [least: number, most: number];

/** A whole number from least to most. */
export const between = (next: () => number, [least, most]: Range): number =>
  least + Math.floor(next() * (most - least + 1));

/**
 * The level data with the maps named in `maps` turned, each a text per row. All
 * else stays, so a type whose maps or parts point somewhere turns those itself.
 */
export function turned<
  Maps extends string,
  Data extends Record<Maps, string[]>,
>(data: Data, maps: readonly Maps[], turn: Turn): Data {
  const rows = maps.map((map) => [map, turnRows(data[map], turn)]);
  return { ...data, ...Object.fromEntries(rows) };
}

/**
 * The moves of a random walk from the start; it ends early where none is left.
 * Where some moves are liked, one of them is taken this `often` (0 to 1).
 */
export function wander<State>(
  next: () => number,
  game: RoomGame<State>,
  steps: number,
  liking?: { isLiked: (move: Move<State>) => boolean; often: number },
): Move<State>[] {
  let state = game.start;
  const walk: Move<State>[] = [];
  for (let n = steps; n > 0; n--) {
    const moves = game.moves(state);
    const liked = liking ? moves.filter(liking.isLiked) : [];
    const from =
      liking && liked.length > 0 && next() < liking.often ? liked : moves;
    const move = from[Math.floor(next() * from.length)];
    if (!move) break;
    state = move.state;
    walk.push(move);
  }
  return walk;
}

/** For each cell those one can walk to from it while the ground stays as it is. */
export const reach = (
  room: Pick<Room, "w" | "h" | "ground">,
): ReadonlySet<number>[] =>
  room.ground.map((_, i) => {
    const found = new Set([i]);
    for (const at of found) {
      for (const dir of DIRS) {
        const to = beside(room, at, dir);
        if (to >= 0 && canWalk(room.ground[at], room.ground[to])) found.add(to);
      }
    }
    return found;
  });

/**
 * Whether something that must be seen is hidden in the first view before the
 * first move. A type's `seen` then says "lost" or "never", whatever the way is.
 */
export function isLost(room: Pick<Room, "w" | "h">, first: Sight): boolean {
  const sight = playSeen(room, [first]);
  return sight === "lost" || sight === "never";
}

/**
 * The first turn of the room that shows every cell in the first view, else the
 * first that can be followed at all. Each turn is solved anew: which of two
 * equal ways is found hangs on how the room lies. `solve` may change the data.
 */
export function bestTurn<Data, Solved extends { data: Data }>(
  data: Data,
  type: {
    turned: (data: Data, turn: Turn) => Data;
    isLost: (data: Data) => boolean;
    solve: (data: Data) => Solved | null;
    seen: (data: Data) => ReturnType<typeof playSeen>;
  },
): (Solved & { isHome: boolean }) | null {
  let best: Solved | null = null;
  for (const turn of TURNS) {
    const lying = type.turned(data, turn);
    if (type.isLost(lying)) continue; // looking is cheaper than solving
    const solved = type.solve(lying);
    if (!solved) continue;
    const sight = type.seen(solved.data);
    if (sight === "home") return { ...solved, isHome: true };
    if (sight === "turned") best ??= solved;
  }
  return best && { ...best, isHome: false };
}

/** A room as its type keeps it, and its effort. */
export type Measured<Of> = { room: Of; effort: number };

/**
 * Makes a fair room harder: `steps` times one to three small changes, kept when
 * the effort rises and the room is still fair, until `target` is reached.
 */
export function improve<Of extends object>(
  next: () => number,
  from: Measured<Of>,
  {
    steps,
    target,
    change,
    measure,
    isFair,
  }: {
    steps: number;
    target: number;
    /** The room with one thing changed, or null when that thing cannot be. */
    change: (next: () => number, room: Of) => Of | null;
    /** Null without a way; the room may come back without what is idle in it. */
    measure: (room: Of) => Measured<Of> | null;
    /** Asked last, and only for harder rooms: it may be slow. */
    isFair: (room: Of) => boolean;
  },
): Of {
  let best = from;
  for (let n = 0; n < steps && best.effort < target; n++) {
    let tried: Of | null = best.room;
    for (let k = between(next, [1, 3]); k > 0 && tried; k--) {
      tried = change(next, tried);
    }
    const found = tried && measure(tried);
    if (!found || found.effort <= best.effort || !isFair(found.room)) continue;
    best = found;
  }
  return best.room;
}

/**
 * How many positions can be reached from the start, not beyond a won one, and
 * from how many of them the room can no longer be won; null when there are more
 * than `budget`.
 */
export function lostIn<State>(
  game: RoomGame<State>,
  budget = HINT_BUDGET,
): { positions: number; lost: number } | null {
  const states = [game.start];
  const indexes = new Map([[game.key(game.start), 0]]);
  /** For each position those that lead to it in one move. */
  const before: number[][] = [[]];
  const winning = new Set<number>();
  for (const [i, state] of states.entries()) {
    if (game.isWon(state)) {
      winning.add(i);
      continue;
    }
    for (const move of game.moves(state)) {
      const key = game.key(move.state);
      let to = indexes.get(key);
      if (to === undefined) {
        if (states.length >= budget) return null;
        to = states.length;
        indexes.set(key, to);
        states.push(move.state);
        before.push([]);
      }
      before[to].push(i);
    }
  }
  for (const i of winning) for (const j of before[i]) winning.add(j);
  return { positions: states.length, lost: states.length - winning.size };
}
