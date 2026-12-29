// Makes rooms of Soft Ground: a random room, random walks in it, and the gems
// and the flag on one of them, so that there is a way. What makes the room a
// puzzle is measured afterwards, on its fewest moves.
import { canonical } from "../../src/core/canonical.ts";
import type { Difficulty } from "../../src/core/level.ts";
import {
  beside,
  canWalk,
  DIRS,
  HINT_BUDGET,
  playSeen,
  replayRoom,
  SOLVE_BUDGET,
  search,
} from "../../src/core/room.ts";
import {
  direct,
  idle,
  type SinkData,
  seen,
} from "../../src/core/types/sink.ts";
import {
  type Ground,
  gameOf,
  parseGround,
} from "../../src/core/types/sink-sim.ts";
import { shuffler, TURNS, type Turn, turnRows } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";

type Range = readonly [least: number, most: number];

/** What the random rooms of an aim are like. */
type Shape = {
  side: Range;
  gems: Range;
  /** Soft cells as drawn; those the fewest moves don't sink are made firm. */
  soft: Range;
  /** Blocks of one height laid over the floor. */
  plateaus: Range;
  /** Moves of a random walk. */
  walk: Range;
  /** Ways to put the gems and the flag that are tried in a room. */
  layouts: number;
};

const SHAPES: Readonly<Record<Difficulty, Shape>> = {
  easy: {
    side: [4, 4],
    gems: [1, 1],
    soft: [2, 4],
    plateaus: [2, 4],
    walk: [10, 20],
    layouts: 1,
  },
  medium: {
    side: [4, 5],
    gems: [1, 2],
    soft: [4, 7],
    plateaus: [3, 6],
    walk: [20, 50],
    layouts: 1,
  },
  hard: {
    side: [5, 6],
    gems: [2, 3],
    soft: [7, 8],
    plateaus: [5, 9],
    walk: [30, 70],
    layouts: 8,
  },
};

/** The height everywhere before the plateaus. */
const FLOOR: Range = [2, 3];
/** A plateau has one of these: often a pit too deep to climb out of. */
const PLATEAU_HEIGHTS: readonly number[] = [0, 0, 1, 2, 3];

/** How often the walk goes onto a cell that can still sink when it may. */
const ONTO_SOFT = 0.7;

/** Walks tried in a room: most of them end in a pit without a way out. */
const WALKS = 20;

/** A hard room is long or deep: this many moves, or this many sinks. */
const LONG = 15;
const DEEP = 7;

/** The owner found medium rooms below it too easy (2026-12-29); sk-m01 has 24. */
const MEDIUM_EFFORT = 26;

type Way = { moves: number; sinks: number; most: number; sunk: Set<number> };

/** The fewest moves that win and what sinks on them. */
function wayOf(room: Ground): Way | "none" | "unknown" {
  const game = gameOf(room);
  const r = search(game, game.start, SOLVE_BUDGET);
  if (r.kind !== "found") return r.kind;
  const last = replayRoom(game, r.moves).states.at(-1);
  const drops = room.ground.map((z, i) => z - (last?.high[i] ?? z));
  return {
    moves: r.moves.length,
    sinks: drops.reduce((sum, d) => sum + d, 0),
    most: Math.max(...drops),
    sunk: new Set(drops.flatMap((d, i) => (d > 0 ? [i] : []))),
  };
}

const effortFrom = (way: Way, gems: number): number =>
  way.moves + 2 * way.sinks + 5 * (gems - 1) + 3 * (way.most - 1);

/** How hard a room is, a whole number, from its fewest moves. */
export function effortOf(data: unknown): number {
  const room = parseGround(data);
  const way = room && wayOf(room);
  if (!way || typeof way === "string") {
    throw new Error("effortOf: a room without a known way");
  }
  return effortFrom(way, room.gems.length);
}

const turned = ({ ground, items, soft }: SinkData, turn: Turn): SinkData => ({
  ground: turnRows(ground, turn),
  items: turnRows(items, turn),
  soft: turnRows(soft, turn),
});

/** A whole number from least to most. */
const between = (next: () => number, [least, most]: Range): number =>
  least + Math.floor(next() * (most - least + 1));

/** A room that the walk it was drawn from wins, or why there is none. */
function draw(next: () => number, shape: Shape): SinkData | { no: string } {
  const shuffled = shuffler(next);
  const side = between(next, shape.side);
  const high = new Array<number>(side * side).fill(between(next, FLOOR));
  for (let n = between(next, shape.plateaus); n > 0; n--) {
    const [w, h] = [between(next, [1, 3]), between(next, [1, 3])];
    const [x, y] = [between(next, [0, side - w]), between(next, [0, side - h])];
    const z =
      PLATEAU_HEIGHTS[between(next, [0, PLATEAU_HEIGHTS.length - 1])] ?? 0;
    for (let i = 0; i < w * h; i++) {
      high[(y + Math.floor(i / w)) * side + x + (i % w)] = z;
    }
  }
  const start = between(next, [0, side * side - 1]);
  const stepsFrom = (
    i: number,
    isFine: (from: number, to: number) => boolean,
  ) =>
    DIRS.map((dir) => beside({ w: side, h: side }, i, dir)).filter(
      (to) => to >= 0 && isFine(high[i] ?? 0, high[to] ?? 0),
    );
  // Soft cells go first where the ground beside them is too low to climb back
  // from: sinking such a wall is what opens a way.
  const isWall = (i: number) =>
    stepsFrom(i, (from, to) => !canWalk(to, from)).length > 0;
  const mixed = shuffled(
    high.flatMap((z, i) => (z > 0 && i !== start ? [i] : [])),
  );
  const soft = [
    ...mixed.filter(isWall),
    ...mixed.filter((i) => !isWall(i)),
  ].slice(0, between(next, shape.soft));
  if (soft.length === 0) return { no: "idle" };

  // The gems and the flag come later: walking does not depend on them.
  const items: string[] = high.map((_, i) => (i === start ? "S" : "."));
  const room = { w: side, h: side, ground: high, items, start, flag: -1 };
  const game = gameOf({ ...room, soft, gems: [] });
  const wander = (): number[] => {
    let state = game.start;
    const cells = [start];
    for (let n = between(next, shape.walk); n > 0; n--) {
      const moves = game.moves(state);
      // A cell sinks when it is left, so what counts is where a move leads.
      const onto = moves.filter(
        ({ state: { at, high: now } }) =>
          soft.includes(at) && (now[at] ?? 0) > 0,
      );
      const from = onto.length > 0 && next() < ONTO_SOFT ? onto : moves;
      const move = from[Math.floor(next() * from.length)];
      if (!move) break;
      state = move.state;
      cells.push(state.at);
    }
    return cells;
  };

  // Where one can walk to from each cell while nothing sinks.
  const within = high.map((_, i) => {
    const found = new Set([i]);
    for (const at of found) {
      for (const to of stepsFrom(at, canWalk)) found.add(to);
    }
    return found;
  });
  // A sign stands on firm ground, and the walk is cut where it ends on some.
  // The best end has the most gems that firm ground does not bring to the flag:
  // without one nearly every room can be won without the sinking.
  const gems = between(next, shape.gems);
  const ends = Array.from({ length: WALKS }, wander).flatMap((walk) => {
    const firm = walk.filter((i) => i !== start && !soft.includes(i));
    return firm.flatMap((flag, n) => {
      const spots = [...new Set(firm.slice(0, n))].filter((i) => i !== flag);
      if (spots.length < gems) return [];
      const needy = spots.filter(
        (i) => !within[start]?.has(i) || !within[i]?.has(flag),
      );
      return [{ flag, spots, needy, worth: Math.min(needy.length, gems) }];
    });
  });
  const most = Math.max(...ends.map((end) => end.worth));
  const layouts = shuffled(ends.filter(({ worth }) => worth === most))
    .slice(0, most > 0 ? shape.layouts : 1)
    .map(({ flag, spots, needy }) => {
      const others = spots.filter((i) => !needy.includes(i));
      const order = [...shuffled(needy), ...shuffled(others)];
      return { flag, gems: order.slice(0, gems) };
    });
  // Of several the longest is taken: few rooms are long by chance. Where no gem
  // needs the sinking there is one: such a room is nearly always thrown away.
  const lengthOf = (layout: (typeof layouts)[number]) => {
    const way = wayOf({ ...room, ...layout, soft });
    return typeof way === "string" ? 0 : way.moves;
  };
  const [layout] =
    layouts.length > 1
      ? layouts
          .map((l) => ({ ...l, length: lengthOf(l) }))
          .sort((a, b) => b.length - a.length)
      : layouts;
  if (!layout) return { no: "too short" };
  items[layout.flag] = "F";
  for (const i of layout.gems) items[i] = "G";

  const rows = (cells: readonly (string | number)[]) =>
    Array.from({ length: side }, (_, y) =>
      cells.slice(y * side, (y + 1) * side).join(""),
    );
  return {
    ground: rows(high),
    items: rows(items),
    soft: rows(high.map((_, i) => (soft.includes(i) ? "#" : "."))),
  };
}

type Solved = { data: SinkData; room: Ground; way: Way };

/** The room with only the soft cells that sink on its fewest moves. */
function withoutDecoys(data: SinkData): Solved | null {
  const room = parseGround(data);
  const way = room && wayOf(room);
  if (!way || typeof way === "string") return null;
  if (room.soft.every((i) => way.sunk.has(i))) return { data, room, way };
  // Firm ground can open another fewest way, so it is solved again.
  const soft = data.soft.map((row, y) =>
    [...row].map((_, x) => (way.sunk.has(y * room.w + x) ? "#" : ".")).join(""),
  );
  return withoutDecoys({ ...data, soft });
}

/**
 * Whether the start, the flag or a gem is hidden in the first view before the
 * first move. `seen` then says "lost" or "never", whatever the way is.
 */
function isLost(data: SinkData): boolean {
  const room = parseGround(data);
  if (!room) return true;
  const pieces = [room.start, room.flag, ...room.gems];
  const sight = playSeen(room, [{ ground: room.ground, boxes: [], pieces }]);
  return sight === "lost" || sight === "never";
}

/**
 * The first turn of the room that shows every cell in the first view, else the
 * first that can be followed at all. Each turn is solved anew: which of two
 * equal ways is found hangs on how the room lies.
 */
function bestTurn(data: SinkData): (Solved & { isHome: boolean }) | null {
  let best: Solved | null = null;
  for (const turn of TURNS) {
    const lying = turned(data, turn);
    if (isLost(lying)) continue; // looking is cheaper than solving
    const solved = withoutDecoys(lying);
    if (!solved) continue;
    const sight = seen(solved.data);
    if (sight === "home") return { ...solved, isHome: true };
    if (sight === "turned") best ??= solved;
  }
  return best && { ...best, isHome: false };
}

/** Why the room is not one for `aim`, or undefined when it is. */
function refusal(
  aim: Difficulty,
  { moves, sinks }: Way,
  effort: number,
  isHome: boolean,
  isDirect: boolean,
): string | undefined {
  if (aim === "easy") {
    if (!isHome) return "hidden";
    return isDirect ? undefined : "not direct";
  }
  if (aim === "medium") {
    if (isDirect) return "too short";
    if (effort < MEDIUM_EFFORT) return "too plain";
    return moves > 14 || sinks > 6 ? "too long" : undefined;
  }
  return moves >= LONG || sinks >= DEEP ? undefined : "too short";
}

/**
 * How many positions can be reached from the start, won ones and those beyond
 * them too; it stops counting one above HINT_BUDGET.
 */
function positionsOf(room: Ground): number {
  const game = gameOf(room);
  const found = new Set([game.key(game.start)]);
  const states = [game.start];
  for (const at of states) {
    for (const { state } of game.moves(at)) {
      const key = game.key(state);
      if (found.has(key)) continue;
      found.add(key);
      if (found.size > HINT_BUDGET) return found.size;
      states.push(state);
    }
  }
  return found.size;
}

export const sink: Generator = {
  make(next, aim) {
    const drawn = draw(next, SHAPES[aim]);
    if ("no" in drawn) return drawn;
    const asDrawn = parseGround(drawn);
    const first = asDrawn ? wayOf(asDrawn) : "none";
    if (first === "none") return { no: "no way" };
    if (first === "unknown") return { no: "unknown" };
    if (idle(drawn)) return { no: "idle" };
    const best = bestTurn(drawn);
    if (!best) return { no: "hidden" };
    const { data, room, way, isHome } = best;
    const effort = effortFrom(way, room.gems.length);
    const no = refusal(aim, way, effort, isHome, direct(data));
    if (no) return { no };
    // The board says when nothing can be won any more, and is only certain of
    // it within this many positions. Last, since few rooms come this far.
    const positions = positionsOf(room);
    if (positions > HINT_BUDGET) return { no: "too large" };
    return {
      data,
      effort,
      facts: {
        size: room.w,
        gems: room.gems.length,
        moves: way.moves,
        sinks: way.sinks,
        "most sinks of a cell": way.most,
        positions,
        "long or deep": way.moves >= LONG || way.sinks >= DEEP ? 1 : 0,
      },
    };
  },
  same(data) {
    const texts = TURNS.map((turn) =>
      canonical(turned(data as SinkData, turn)),
    );
    return texts.sort((a, b) => (a < b ? -1 : 1))[0];
  },
};
