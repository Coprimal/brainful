// Makes rooms of Water Level: random ground with valves and gems, and the flag
// on the cell that is the most work to get to. No cell counts that one comes to
// with every gem and without a turn of a valve, so the room is a puzzle from the
// start; small changes then make it harder. What counts in the end is measured
// on the fewest moves that win.
import { canonical } from "../../src/core/canonical.ts";
import { CAMERA, HOME_ANGLE, STEP } from "../../src/core/iso.ts";
import type { Ranked } from "../../src/core/level.ts";
import {
  beside,
  DIRS,
  MAX_SIDE,
  type Move,
  type RoomGame,
  SOLVE_BUDGET,
  search,
} from "../../src/core/room.ts";
import {
  direct,
  idle,
  seen,
  type WaterData,
} from "../../src/core/types/water.ts";
import {
  gameOf as gameOfPool,
  MAX_GEMS,
  MAX_WATER,
  type Pool,
  parsePool,
  type State,
  valveOf,
} from "../../src/core/types/water-sim.ts";
import { shuffler, TURNS, type Turn } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";
import {
  bestTurn,
  between,
  isLost,
  lostIn,
  type Measured,
  type Range,
  turned,
} from "./room-kit.ts";

/** What the rooms of an aim are like: the size table, and how they are drawn. */
type Shape = {
  side: number;
  valves: number;
  gems: Range;
  moves: Range;
  /** Turns of a valve. */
  turns: Range;
  /** How many valves may be there that the fewest moves never turn. */
  spare: number;
  /** Blocks of one height laid over the floor. */
  plateaus: Range;
  /** A room is made harder up to an effort drawn from these. */
  target: Range;
};

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  easy: {
    side: 4,
    valves: 1,
    gems: [1, 1],
    moves: [6, 12],
    turns: [1, 1],
    spare: 0,
    plateaus: [3, 6],
    target: [9, 14],
  },
  medium: {
    side: 5,
    valves: 3,
    gems: [2, 2],
    moves: [13, 20],
    turns: [3, 4],
    spare: 1,
    plateaus: [4, 8],
    target: [27, 36],
  },
  hard: {
    side: 6,
    valves: 4,
    gems: [3, 4],
    moves: [35, 60],
    turns: [6, 12],
    spare: 1,
    plateaus: [6, 12],
    target: [65, 90],
  },
};

/** The highest floor. */
const MAX_HEIGHT = 3;
/** A plateau has one of these heights. */
const HEIGHTS: readonly number[] = [0, 0, 1, 1, 2, 2, 3];

/**
 * Changes tried for each point of effort that a room has got to, and for eighty
 * more: most rooms that get harder slowly never get there.
 */
const PACE = 10;
/** Rooms drawn for a start before the try is given up. */
const STARTS = 10_000;
/** How readily a change that makes it easier is taken, in points of effort. */
const WARMTH = 1;
/** Taken off the effort for each valve too many that is never turned. */
const NOT_TURNED = 20;

type Way = { moves: number; turns: number };

type WalkedWay = Way & {
  /** How many valves are never turned. */
  spare: number;
  /** The cells it goes over, the last one left out. */
  over: Set<number>;
};

/** The game with numbers for its keys: looking them up is most of the work. */
const gameOf = (pool: Pool, hasValves?: boolean): RoomGame<State> => ({
  ...gameOfPool(pool, hasValves),
  // From 144 on, so that no number with a gem is one with none.
  key: ({ at, water, left }) =>
    left.reduce((n, gem) => n * 37 + gem + 1, (at + 36) * 4 + water),
});

/**
 * The fewest moves that win, and of each count the least that a way of so many
 * moves has: so both are the same however the room lies. Null when no way is
 * known. `countsOf` says what one move adds to each of the `counts` numbers.
 */
function fewest<State>(
  game: RoomGame<State>,
  counts: number,
  countsOf: (from: State, move: Move<State>) => number[],
): { moves: number; least: number[] } | null {
  type Node = { state: State; least: number[] };
  const lower = (a: number[], b: number[]) =>
    a.map((n, i) => Math.min(n, b[i] ?? n));
  const start = { state: game.start, least: new Array<number>(counts).fill(0) };
  const had = new Set([game.key(game.start)]);
  let ring: Node[] = [start];
  for (let moves = 1; ring.length > 0; moves++) {
    const next = new Map<string | number, Node>();
    let won: number[] | null = null;
    for (const from of ring) {
      for (const move of game.moves(from.state)) {
        const key = game.key(move.state);
        if (had.has(key)) continue;
        const more = countsOf(from.state, move);
        const least = more.map((n, i) => n + (from.least[i] ?? 0));
        const old = next.get(key);
        if (game.isWon(move.state)) won = lower(won ?? least, least);
        else if (old) old.least = lower(old.least, least);
        else next.set(key, { state: move.state, least });
      }
    }
    if (won) return { moves, least: won };
    for (const key of next.keys()) had.add(key);
    if (had.size > SOLVE_BUDGET) return null;
    ring = [...next.values()];
  }
  return null;
}

/** The fewest moves that win, and the fewest turns in so many moves. */
function wayOf(pool: Pool): Way | null {
  const way = fewest(gameOf(pool), 1, (_, { isUse }) => [isUse ? 1 : 0]);
  return way && { moves: way.moves, turns: way.least[0] ?? 0 };
}

const effortFrom = ({ moves, turns }: Way, gems: number): number =>
  moves + 3 * turns + 5 * (gems - 1);

/** How hard a room is, a whole number, from its fewest moves. */
function effortOf(data: unknown): number {
  const pool = parsePool(data);
  const way = pool && wayOf(pool);
  if (!way) throw new Error("effortOf: a room without a known way");
  return effortFrom(way, pool.gems.length);
}

const lying = (data: WaterData, turn: Turn): WaterData =>
  turned(data, ["ground", "items"], turn);

const dataOf = ({ w, h, ground, items, water }: Pool): WaterData => {
  const rows = (cells: readonly (string | number)[]) =>
    Array.from({ length: h }, (_, y) =>
      cells.slice(y * w, (y + 1) * w).join(""),
    );
  return { ground: rows(ground), items: rows(items), water };
};

/** The room with other things on the same ground. */
const withItems = (pool: Pool, items: string[]): Pool => ({
  ...pool,
  items,
  start: items.indexOf("S"),
  flag: items.indexOf("F"),
  gems: items.flatMap((c, i) => (c === "G" ? [i] : [])),
});

/** The most positions of a room: each cell, height of the water, gems left. */
const POSITIONS = MAX_SIDE ** 2 * (MAX_WATER + 1) * 2 ** MAX_GEMS;
// The tables of `firstWays`. Each call fills them anew and is done with them
// before the next one starts, so nothing stays from one room to another.
const queue = new Int32Array(POSITIONS);
/** The position each one is first reached from; -1: not reached. */
const before = new Int32Array(POSITIONS);

/**
 * For each cell the fewest moves that bring one there dry and with every gem.
 * The rules are those of `gameOf`, its flag left out, only faster: this is what
 * `harder` does most of the time.
 */
function firstWays(pool: Pool, hasValves = true): Map<number, WalkedWay> {
  const { ground, items, gems } = pool;
  const size = ground.length;
  const near = ground.flatMap((_, i) =>
    DIRS.map((dir) => beside(pool, i, dir)),
  );
  const valves = items.map((c) => (hasValves ? valveOf(c) : null));
  const isOn = (at: number, water: number) => (ground[at] as number) >= water;
  const first = new Map<number, WalkedWay>();
  const wayTo = (position: number): WalkedWay => {
    const over = new Set<number>();
    const turned = new Set<number>();
    const way = { moves: 0, turns: 0 };
    for (let to = position; before[to] !== to; way.moves++) {
      const from = before[to] as number;
      over.add(from % size);
      // One stays on the cell only to turn its valve.
      if (from % size === to % size) {
        way.turns++;
        turned.add(from % size);
      }
      to = from;
    }
    const all = items.filter((c) => valveOf(c) !== null).length;
    return { ...way, spare: all - turned.size, over };
  };
  before.fill(-1);
  let count = 0;
  const add = (at: number, water: number, left: number, from: number) => {
    const gem = isOn(at, water) ? gems.indexOf(at) : -1;
    const now = gem < 0 ? left : left & ~(1 << gem);
    const position = (now * (MAX_WATER + 1) + water) * size + at;
    if (before[position] !== -1) return;
    before[position] = from < 0 ? position : from;
    queue[count++] = position;
    if (now > 0 || first.has(at) || !isOn(at, water)) return;
    first.set(at, wayTo(position));
  };
  add(pool.start, pool.water, 2 ** gems.length - 1, -1);
  for (let q = 0; q < count; q++) {
    const position = queue[q] as number;
    const at = position % size;
    const rest = Math.floor(position / size);
    const water = rest % (MAX_WATER + 1);
    const left = Math.floor(rest / (MAX_WATER + 1));
    const height = Math.max(ground[at] as number, water);
    for (let d = 0; d < DIRS.length; d++) {
      const to = near[at * DIRS.length + d] as number;
      if (to < 0 || (ground[to] as number) > height) continue;
      add(to, water, left, position);
    }
    const level = valves[at] ?? null;
    if (level === null || level === water || !isOn(at, water)) continue;
    add(at, level, left, position);
  }
  return first;
}

/** Where a cell's top is looked at, as `seenShare` does it: 5 x 5 points. */
const SAMPLES = [0.1, 0.3, 0.5, 0.7, 0.9];
/**
 * For each quarter turn of the view and each of those points: the cells that the
 * line from it to the eye goes over, and how much higher their floor must be to
 * hide it.
 */
const LINES = [0, 1, 2, 3].map((quarter) => {
  const angle = ((HOME_ANGLE + 90 * quarter) * Math.PI) / 180;
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  const rise = Math.tan((CAMERA * Math.PI) / 180) / STEP;
  return SAMPLES.flatMap((u) =>
    SAMPLES.map((v) => {
      const line: { x: number; y: number; z: number }[] = [];
      for (let [x, y, z] = [0, 0, 0]; z < MAX_HEIGHT; ) {
        const toX = (Math.abs(x) + (sin > 0 ? 1 - u : u)) / Math.abs(sin);
        const toY = (Math.abs(y) + (cos > 0 ? 1 - v : v)) / Math.abs(cos);
        if (toX < toY) x += Math.sign(sin);
        else y += Math.sign(cos);
        z = Math.min(toX, toY) * rise;
        line.push({ x, y, z });
      }
      return line;
    }),
  );
});

/** Whether at least half of a cell's floor can be seen, as `seenShare` says. */
function isSeen({ w, h, ground }: Pool, cell: number, quarter: number) {
  const [x, y] = [cell % w, Math.floor(cell / w)];
  const floor = ground[cell] as number;
  const lines = LINES[quarter] ?? [];
  const open = lines.filter((line) =>
    line.every((over) => {
      const [i, j] = [x + over.x, y + over.y];
      if (i < 0 || j < 0 || i >= w || j >= h) return true;
      return (ground[j * w + i] as number) - floor <= over.z;
    }),
  );
  return 2 * open.length >= lines.length;
}

/**
 * The room with its flag where the effort is greatest, from `least` to `most`,
 * or null when there is no such place. What is on the ground can be seen in the
 * first view, and each cell of the way from some side.
 */
function flagged(
  pool: Pool,
  spare: number,
  [least, most]: Range,
): Measured<Pool> | null {
  const items = pool.items.map((c) => (c === "F" ? "." : c));
  const room = withItems(pool, items);
  const gems = room.gems.length;
  const ways = [...firstWays(room)].flatMap(([flag, way]) => {
    const full = effortFrom(way, gems);
    const effort = full - NOT_TURNED * Math.max(0, way.spare - spare);
    const isIn = items[flag] === "." && effort >= least && full <= most;
    return isIn ? [{ flag, effort, over: way.over }] : [];
  });
  if (ways.length === 0) return null;
  if (items.some((c, i) => c !== "." && !isSeen(room, i, 0))) return null;
  const idly = firstWays(room, false);
  const best = ways
    .sort((a, b) => b.effort - a.effort)
    .find(
      ({ flag, over }) =>
        !idly.has(flag) &&
        isSeen(room, flag, 0) &&
        [...over].every((i) => [0, 1, 2, 3].some((q) => isSeen(room, i, q))),
    );
  if (!best) return null;
  const { flag, effort } = best;
  const withFlag = items.map((c, i) => (i === flag ? "F" : c));
  return { room: withItems(room, withFlag), effort };
}

/** Random ground with a start, its valves and its gems, no flag yet. */
function draw(next: () => number, shape: Shape): Pool | null {
  const { side } = shape;
  const ground = new Array<number>(side * side).fill(between(next, [0, 2]));
  for (let n = between(next, shape.plateaus); n > 0; n--) {
    const [w, h] = [between(next, [1, 3]), between(next, [1, 3])];
    const [x, y] = [between(next, [0, side - w]), between(next, [0, side - h])];
    const z = HEIGHTS[between(next, [0, HEIGHTS.length - 1])] ?? 0;
    for (let i = 0; i < w * h; i++) {
      ground[(y + Math.floor(i / w)) * side + x + (i % w)] = z;
    }
  }
  const water = between(next, [0, MAX_WATER]);
  const [start = 0, ...others] = shuffler(next)([...ground.keys()]);
  if ((ground[start] ?? 0) < water) return null;
  const items: string[] = ground.map((_, i) => (i === start ? "S" : "."));
  const valves = others.slice(0, shape.valves);
  const gems = others.slice(shape.valves).slice(0, between(next, shape.gems));
  for (const i of valves) items[i] = String(between(next, [0, MAX_WATER]));
  for (const i of gems) items[i] = "G";
  const room = { w: side, h: side, ground, items, start, flag: -1 };
  return withItems({ ...room, water, gems }, items);
}

/** The room with one thing changed, or null when that thing cannot be. */
function changed(next: () => number, pool: Pool): Pool | null {
  const { ground, items, water } = pool;
  const i = between(next, [0, ground.length - 1]);
  const kind = next();
  if (kind < 0.1) {
    // A valve gets another number.
    const valves = items.flatMap((c, k) => (valveOf(c) === null ? [] : [k]));
    const valve = valves[between(next, [0, valves.length - 1])];
    const level = String(between(next, [0, MAX_WATER]));
    return withItems(
      pool,
      items.map((c, k) => (k === valve ? level : c)),
    );
  }
  if (kind < 0.5) {
    // One of the things goes to another cell.
    const things = items.flatMap((c, k) => (".F".includes(c) ? [] : [k]));
    const from = things[between(next, [0, things.length - 1])] ?? 0;
    if (!".F".includes(items[i] ?? "")) return null;
    if (items[from] === "S" && (ground[i] ?? 0) < water) return null;
    return withItems(
      pool,
      items.map((c, k) =>
        k === i ? (items[from] ?? ".") : k === from ? "." : c,
      ),
    );
  }
  const z = between(next, [0, 3]);
  if (z === ground[i] || (items[i] === "S" && z < water)) return null;
  return { ...pool, ground: ground.map((old, k) => (k === i ? z : old)) };
}

type Solved = { data: WaterData; pool: Pool; way: Way };

function solved(data: WaterData): Solved | null {
  const pool = parsePool(data);
  const way = pool && wayOf(pool);
  return way && { data, pool, way };
}

/** Whether the start, the flag, a gem or a valve is hidden in the first view. */
const isHidden = (pool: Pool): boolean =>
  isLost(pool, {
    ground: pool.ground,
    boxes: [],
    pieces: pool.items.flatMap((c, i) => (c === "." ? [] : [i])),
  });

const bestLying = (pool: Pool) =>
  bestTurn(dataOf(pool), {
    turned: lying,
    isLost: (data) => isHidden(parsePool(data) ?? pool),
    solve: solved,
    seen,
  });

/** The room made harder up to `target`, or as far as it goes, not above `most`. */
function harder(
  next: () => number,
  from: Measured<Pool>,
  { target, most, spare }: { target: number; most: number; spare: number },
): Pool {
  let [now, best] = [from, from];
  for (let n = 0; n < PACE * (best.effort + 80) && best.effort < target; n++) {
    let tried: Pool | null = now.room;
    for (let k = between(next, [1, 3]); k > 0 && tried; k--) {
      tried = changed(next, tried);
    }
    // A step down is taken too, the smaller the more often: the way up from
    // most rooms leads through an easier one.
    const least = now.effort + WARMTH * Math.log(next());
    const found = tried && flagged(tried, spare, [least, most]);
    if (!found) continue;
    now = found;
    if (now.effort > best.effort) best = now;
  }
  return best.room;
}

/** The cells where one can never be. */
function deadCells(pool: Pool): Set<number> {
  const game = gameOf(pool);
  const dead = new Set(pool.ground.keys());
  const had = new Set([game.key(game.start)]);
  const states = [game.start];
  for (const state of states) {
    for (const cell of [state.at]) dead.delete(cell);
    if (game.isWon(state)) continue;
    for (const { state: to } of game.moves(state)) {
      const key = game.key(to);
      if (had.has(key)) continue;
      had.add(key);
      states.push(to);
    }
  }
  return dead;
}

/**
 * Whether more than a third of the room is dead, or a whole line at its
 * border: then it is a smaller room with something beside it.
 */
function hasDeadArea({ w, h }: Pool, dead: Set<number>): boolean {
  const row = [...Array(w).keys()];
  const column = [...Array(h).keys()].map((y) => y * w);
  const lines = [
    row,
    row.map((i) => i + (h - 1) * w),
    column,
    column.map((i) => i + w - 1),
  ];
  return (
    dead.size > (w * h) / 3 ||
    lines.some((line) => line.every((i) => dead.has(i)))
  );
}

/** Whether some turn of a valve loses a room that could be won before it. */
function isTrap(pool: Pool, valve: number): boolean {
  const game = gameOf(pool);
  const wins = (state: State) => search(game, state, SOLVE_BUDGET).kind;
  const had = new Set([game.key(game.start)]);
  const states = [game.start];
  for (const state of states) {
    if (game.isWon(state)) continue;
    for (const { state: to, isUse } of game.moves(state)) {
      const isTurn = isUse && to.at === valve;
      if (isTurn && wins(state) === "found" && wins(to) === "none") return true;
      const key = game.key(to);
      if (had.has(key)) continue;
      had.add(key);
      states.push(to);
    }
  }
  return false;
}

/**
 * Whether something in the room does nothing: a gem that makes the way no
 * longer, or a valve that is not needed for so short a way and, with
 * `hasTraps`, is no trap either.
 */
function hasIdleThing(pool: Pool, moves: number, hasTraps: boolean): boolean {
  const isFree = (cell: number) => {
    const items = pool.items.map((c, i) => (i === cell ? "." : c));
    const game = gameOf(withItems(pool, items));
    const left = search(game, game.start, SOLVE_BUDGET);
    if (left.kind === "found") return left.moves.length === moves;
    return left.kind === "unknown";
  };
  const valves = pool.items.flatMap((c, i) => (valveOf(c) === null ? [] : [i]));
  return (
    (pool.gems.length > 1 && pool.gems.some(isFree)) ||
    valves.some((i) => isFree(i) && !(hasTraps && isTrap(pool, i)))
  );
}

/** Why the room is not one for `aim`, or undefined when it is. */
function refusal(
  aim: Ranked,
  { data, way, isHome }: Solved & { isHome: boolean },
  lost: number,
): string | undefined {
  const { moves, turns } = SHAPES[aim];
  if (way.moves < moves[0] || way.turns < turns[0]) return "too short";
  if (way.moves > moves[1] || way.turns > turns[1]) return "too long";
  // Some step down that can't be taken back.
  if (aim !== "easy") {
    return direct(data) || lost === 0 ? "too plain" : undefined;
  }
  if (!isHome) return "hidden";
  return direct(data) ? undefined : "not direct";
}

const water: Generator = {
  make(next, aim) {
    const shape = SHAPES[aim];
    const target = between(next, shape.target);
    const most = aim === "hard" ? Number.POSITIVE_INFINITY : target;
    let from: Measured<Pool> | null = null;
    for (let n = 0; n < STARTS && !from; n++) {
      const drawn = draw(next, shape);
      from =
        drawn && flagged(drawn, shape.spare, [Number.NEGATIVE_INFINITY, most]);
    }
    if (!from) return { no: "no start" };
    const climb = { target, most, spare: shape.spare };
    const room = harder(next, from, climb);
    if (idle(dataOf(room))) return { no: "idle" };
    const counts = lostIn(gameOf(room));
    if (!counts) return { no: "too large" };
    if (aim === "easy" && counts.lost > 0) return { no: "dead end" };
    if (hasDeadArea(room, deadCells(room))) return { no: "dead area" };
    const best = bestLying(room);
    if (!best) return { no: "hidden" };
    const no = refusal(aim, best, counts.lost);
    if (no) return { no };
    const { data, pool, way } = best;
    if (hasIdleThing(pool, way.moves, aim !== "easy")) {
      return { no: "idle valve or gem" };
    }
    return {
      data,
      effort: effortFrom(way, pool.gems.length),
      facts: {
        size: pool.w,
        valves: shape.valves,
        gems: pool.gems.length,
        moves: way.moves,
        "turns of a valve": way.turns,
        positions: counts.positions,
        "lost positions": counts.lost,
      },
    };
  },
  same(data) {
    const texts = TURNS.map((turn) =>
      canonical(lying(data as WaterData, turn)),
    );
    return texts.sort((a, b) => (a < b ? -1 : 1))[0];
  },
  effortOf,
};

export const maker = (): Generator => ({ ...water });
