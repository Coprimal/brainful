// Makes rooms of Bubbles: random ground with its crates, and the flag on the
// cell that is the most work to get to. No cell counts that one comes to without
// a bubble or without one of the crates, so the room is a puzzle from the start;
// small changes then make it harder. What counts in the end is measured on the
// fewest moves that win.
import { canonical } from "../../src/core/canonical.ts";
import {
  BASE,
  type Box,
  CAMERA,
  cellBox,
  HOME_ANGLE,
  STEP,
} from "../../src/core/iso.ts";
import type { Ranked } from "../../src/core/level.ts";
import {
  BOX_INSET,
  type Boxed,
  beside,
  canWalk,
  DIRS,
  type Move,
  type RoomData,
  type RoomGame,
  replayRoom,
  SOLVE_BUDGET,
  search,
  topOf,
} from "../../src/core/room.ts";
import { direct, idle, seen } from "../../src/core/types/bubble.ts";
import {
  gameOf as gameOfLoft,
  type Loft,
  loftOf,
  parseLoft,
  type State,
} from "../../src/core/types/bubble-sim.ts";
import { shuffler, TURNS, type Turn } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";
import {
  bestTurn,
  between,
  lostIn,
  type Measured,
  type Range,
  turned,
} from "./room-kit.ts";

/** What the random rooms of an aim are like. */
type Shape = {
  side: number;
  crates: number;
  /** Blocks of one height laid over the floor. */
  plateaus: Range;
  /** A room is made harder up to an effort drawn from these. */
  target: Range;
};

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  easy: { side: 4, crates: 1, plateaus: [5, 9], target: [7, 11] },
  medium: { side: 5, crates: 2, plateaus: [4, 8], target: [22, 30] },
  hard: { side: 6, crates: 3, plateaus: [7, 12], target: [58, 75] },
};

/** A plateau has one of these heights, over a floor of 0. */
const HEIGHTS: readonly number[] = [0, 1, 1, 2, 2, 3, 3];
/** The highest floor a crate may start on. */
const MAX_FOOT = 2;

/** What the size table asks of the fewest moves. */
const EASY_MOVES = 4;
const MEDIUM = { moves: [10, 16], taps: [2, 5] } as const;
const HARD = { moves: 30, taps: 6 } as const;

/** A room with more positions is not looked at. */
const POSITIONS = 2_000;
/**
 * Changes tried for each point of effort that a room has got to, and for sixty
 * more: most rooms that get harder slowly never get there, nor do those that
 * begin with two crates not needed.
 */
const PACE = 10;
/** Rooms drawn for a start before the try is given up. */
const STARTS = 10_000;
/** How readily a change that makes it easier is taken, in points of effort. */
const WARMTH = 1;
/** Taken off the effort for each crate that is not needed. */
const NOT_NEEDED = 40;

type Way = { moves: number; taps: number };

/** More of the fewest moves, for what an aim asks. */
type FullWay = Way & {
  /** Pushes of a crate in its bubble over a floor that lies lower. */
  carries: number;
};

/** The game with numbers for its keys: looking them up is most of the work. */
const gameOf = (loft: Loft, hasForce?: boolean): RoomGame<State> => ({
  ...gameOfLoft(loft, hasForce),
  key: ({ at, crates, up }) =>
    crates.reduce((n, { cell, z }) => (n * 36 + cell) * 8 + z, at * 4 + up + 1),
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

/** The fewest moves that win, and the fewest taps and carries in so many. */
function wayOf(loft: Loft): FullWay | null {
  const way = fewest(gameOf(loft), 2, (from, { state, isUse }) => {
    const up = state.crates[state.up];
    const wasAt = from.crates[state.up]?.cell;
    const others = state.crates.filter((crate) => crate !== up);
    const isCarry =
      up && up.cell !== wasAt && topOf(loft, others, up.cell) < up.z;
    return [isUse ? 1 : 0, isCarry ? 1 : 0];
  });
  if (!way) return null;
  const [taps = 0, carries = 0] = way.least;
  return { moves: way.moves, taps, carries };
}

/** Whether the fewest moves move each of the crates, whichever way one takes. */
const movesAll = (loft: Loft, moves: number): boolean =>
  loft.crates.every((crate, n) => {
    const game = gameOf(loft);
    const isStill = ({ state }: Move<State>) =>
      state.crates[n]?.cell === crate.cell && state.crates[n]?.z === crate.z;
    const still = {
      ...game,
      moves: (state: State) => game.moves(state).filter(isStill),
    };
    const left = search(still, still.start, SOLVE_BUDGET);
    if (left.kind === "found") return left.moves.length !== moves;
    return left.kind === "none";
  });

const effortFrom = (way: Way, crates: number) =>
  way.moves + 3 * way.taps + 5 * (crates - 1);

/** How hard a room is, a whole number, from its fewest moves. */
function effortOf(data: unknown): number {
  const loft = parseLoft(data);
  const way = loft && wayOf(loft);
  if (!way) throw new Error("effortOf: a room without a known way");
  return effortFrom(way, loft.crates.length);
}

const lying = (data: RoomData, turn: Turn): RoomData =>
  turned(data, ["ground", "items"], turn);

const rowsOf = (cells: readonly (string | number)[], w: number): string[] =>
  Array.from({ length: cells.length / w }, (_, y) =>
    cells.slice(y * w, (y + 1) * w).join(""),
  );

const dataOf = ({ w, ground, items }: Loft): RoomData => ({
  ground: rowsOf(ground, w),
  items: rowsOf(items, w),
});

/** The room with other things on the same ground. */
const withItems = (loft: Loft, items: string[]): Loft =>
  loftOf({
    ...loft,
    items,
    start: items.indexOf("S"),
    flag: items.indexOf("F"),
  });

const without = (loft: Loft, cell: number): Loft =>
  withItems(
    loft,
    loft.items.map((c, i) => (i === cell ? "." : c)),
  );

// The tables of `firstWays`. Each call fills them anew and is done with them
// before the next one starts, so nothing stays from one room to another.
const SLOTS = 1 << 14;
const FREE = 2 ** 32 - 1;
const table = new Uint32Array(SLOTS);
const queue = new Uint32Array(POSITIONS);
const movesTo = new Int32Array(POSITIONS);
const tapsTo = new Int32Array(POSITIONS);

/**
 * For each cell the fewest moves that bring one there, or null above POSITIONS.
 * The rules are those of `gameOf`, its flag left out, only faster: this is what
 * `harder` does most of the time. A position is one number: the walker's cell,
 * the crate in the bubble, and the cell and the foot of each crate. The largest
 * is 36 cells x 4 x (36 x 8)^3, below 2^32.
 */
function firstWays(loft: Loft, hasForce = true): Map<number, Way> | null {
  const { ground, crates } = loft;
  const count = crates.length;
  const near = ground.flatMap((_, i) =>
    DIRS.map((dir) => beside(loft, i, dir)),
  );
  const places = ground.length * 8;
  /** Of the position looked at: cell x 8 + foot of each crate. */
  const place = crates.map(({ cell, z }) => cell * 8 + z);
  const first = new Map<number, Way>();
  table.fill(FREE);
  let size = 0;
  /** How high one stands on a cell, crate `but` left out. */
  const top = (cell: number, but = -1) => {
    let high = ground[cell] as number;
    for (let n = 0; n < count; n++) {
      const p = place[n] as number;
      if (n !== but && p >> 3 === cell) high = Math.max(high, (p & 7) + 1);
    }
    return high;
  };
  /** The crate whose top is at this height of a cell, or -1. */
  const crateAt = (cell: number, high: number) => {
    for (let n = 0; n < count; n++) {
      if (place[n] === cell * 8 + high - 1) return n;
    }
    return -1;
  };
  const isFree = (n: number) => {
    const cell = (place[n] as number) >> 3;
    return crateAt(cell, top(cell)) === n;
  };
  /** Adds a position with the crates as in `place`; false without room. */
  const add = (at: number, up: number, last: number, taps: number) => {
    let key = at * 4 + up + 1;
    for (let n = 0; n < count; n++) key = key * places + (place[n] as number);
    let slot = Math.imul(key, 0x9e3779b1) >>> 18;
    for (; table[slot] !== FREE; slot = (slot + 1) % SLOTS) {
      if (table[slot] === key) return true;
    }
    if (size === POSITIONS) return false;
    table[slot] = key;
    queue[size] = key;
    movesTo[size] = last < 0 ? 0 : (movesTo[last] as number) + 1;
    tapsTo[size] = last < 0 ? 0 : (tapsTo[last] as number) + taps;
    size++;
    return true;
  };
  add(loft.start, -1, -1, 0);
  for (let q = 0; q < size; q++) {
    let rest = queue[q] as number;
    for (let n = count - 1; n >= 0; n--) {
      place[n] = rest % places;
      rest = Math.floor(rest / places);
    }
    const at = rest >> 2;
    const up = (rest & 3) - 1;
    if (!first.has(at)) {
      first.set(at, { moves: movesTo[q] as number, taps: tapsTo[q] as number });
    }
    const from = top(at);
    for (let d = 0; d < 4; d++) {
      const to = near[at * 4 + d] as number;
      if (to < 0) continue;
      const high = top(to);
      if (!canWalk(from, high)) continue;
      const k = high > from ? crateAt(to, high) : -1;
      const behind = k < 0 ? -1 : (near[to * 4 + d] as number);
      const floor = behind < 0 ? Number.POSITIVE_INFINITY : top(behind);
      const old = place[k];
      if (floor <= from) place[k] = behind * 8 + (k === up ? from : floor);
      if (!add(to, up, q, 0)) return null;
      if (old !== undefined) place[k] = old;
    }
    if (!hasForce || (up >= 0 && !isFree(up))) continue;
    for (let n = 0; n < count; n++) {
      if (!isFree(n)) continue;
      const old = place[n] as number;
      const last = place[up];
      if (last !== undefined) {
        place[up] = (last >> 3) * 8 + top(last >> 3, up);
      }
      if (n !== up) place[n] = old + 1;
      const isAdded = add(at, n === up ? -1 : n, q, 1);
      place[n] = old;
      if (last !== undefined) place[up] = last;
      if (!isAdded) return null;
    }
  }
  return first;
}

/**
 * The room with its flag where the effort is greatest, from `least` to `most`,
 * or null when there is no such place.
 */
function flagged(
  loft: Loft,
  least: number,
  most: number,
): Measured<Loft> | null {
  const room = without(loft, loft.flag);
  const { crates, items } = room;
  let ways = [...(firstWays(room) ?? [])].flatMap(([flag, way]) => {
    const effort = effortFrom(way, crates.length);
    const isIn = effort >= least && effort <= most;
    return items[flag] === "." && isIn ? [{ flag, effort }] : [];
  });
  // The cheapest searches first: most rooms are out after one of them.
  for (const { cell } of crates) {
    if (ways.length === 0) return null;
    const first = firstWays(without(room, cell));
    ways = ways
      .map(({ flag, effort }) => {
        const isSpare = !first || first.has(flag);
        return { flag, effort: isSpare ? effort - NOT_NEEDED : effort };
      })
      .filter(({ effort }) => effort >= least);
  }
  const idly = ways.length > 0 && firstWays(room, false);
  if (!idly) return null;
  const [best] = ways
    .filter(({ flag }) => !idly.has(flag))
    .sort((a, b) => b.effort - a.effort);
  if (!best) return null;
  const { flag, effort } = best;
  return {
    room: withItems(
      room,
      items.map((c, i) => (i === flag ? "F" : c)),
    ),
    effort,
  };
}

/** Random ground with a start and its crates, no flag yet. */
function draw(next: () => number, { side, crates, plateaus }: Shape): Loft {
  const ground = new Array<number>(side * side).fill(0);
  for (let n = between(next, plateaus); n > 0; n--) {
    const [w, h] = [between(next, [1, 3]), between(next, [1, 3])];
    const [x, y] = [between(next, [0, side - w]), between(next, [0, side - h])];
    const z = HEIGHTS[between(next, [0, HEIGHTS.length - 1])] ?? 0;
    for (let i = 0; i < w * h; i++) {
      ground[(y + Math.floor(i / w)) * side + x + (i % w)] = z;
    }
  }
  const [start, ...cells] = shuffler(next)([...ground.keys()]).filter(
    (i) => (ground[i] ?? 0) <= MAX_FOOT,
  );
  const full = cells.slice(0, crates);
  const items = ground.map((_, i) =>
    i === start ? "S" : full.includes(i) ? "B" : ".",
  );
  return loftOf({
    w: side,
    h: side,
    ground,
    items,
    start: items.indexOf("S"),
    flag: -1,
  });
}

/** The room with one thing changed, or null when that thing cannot be. */
function changed(next: () => number, loft: Loft): Loft | null {
  const { ground, items } = loft;
  const i = between(next, [0, ground.length - 1]);
  if (next() < 0.4) {
    // The start or a crate goes to another cell.
    const signs = items.flatMap((c, k) => (c === "S" || c === "B" ? [k] : []));
    const from = signs[between(next, [0, signs.length - 1])] ?? 0;
    if (items[i] === "S" || items[i] === "B") return null;
    if (items[from] === "B" && (ground[i] ?? 0) > MAX_FOOT) return null;
    return withItems(
      loft,
      items.map((c, k) =>
        k === i ? (items[from] ?? ".") : k === from ? "." : c,
      ),
    );
  }
  const z = between(next, [0, 3]);
  if (z === ground[i] || (items[i] === "B" && z > MAX_FOOT)) return null;
  const high = ground.map((old, k) => (k === i ? z : old));
  return loftOf({ ...loft, ground: high });
}

type Solved = { data: RoomData; loft: Loft; way: FullWay };

function solved(data: RoomData): Solved | null {
  const loft = parseLoft(data);
  const way = loft && wayOf(loft);
  return way && { data, loft, way };
}

/** Where a top is looked at, as `seenShare` does it: 5 x 5 points. */
const SAMPLES = [0.1, 0.3, 0.5, 0.7, 0.9];
/** How fast the line to the eye rises. */
const RISE = Math.tan((CAMERA * Math.PI) / 180) / STEP;

/**
 * Whether at least half of a box's top can be seen, `quarter` turns of the view
 * from the first one. Says what `seenShare` says, only much faster: a
 * point is hidden when the line from it to the eye goes through another box.
 */
function isSeen(boxes: readonly Box[], i: number, quarter: number): boolean {
  const { x0, x1, y0, y1, z1: z } = boxes[i] as Box;
  const angle = ((HOME_ANGLE + 90 * quarter) * Math.PI) / 180;
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  const isOver = (x: number, y: number) => (b: Box) => {
    const [ax, bx] = [(b.x0 - x) / sin, (b.x1 - x) / sin];
    const [ay, by] = [(b.y0 - y) / cos, (b.y1 - y) / cos];
    const [az, bz] = [(b.z0 - z) / RISE, (b.z1 - z) / RISE];
    const from = Math.max(Math.min(ax, bx), Math.min(ay, by), az, 0);
    return from < Math.min(Math.max(ax, bx), Math.max(ay, by), bz);
  };
  const high = boxes.filter((b) => b.z1 > z);
  let open = 0;
  for (const u of SAMPLES) {
    for (const v of SAMPLES) {
      if (!high.some(isOver(x0 + (x1 - x0) * u, y0 + (y1 - y0) * v))) open++;
    }
  }
  return 2 * open >= SAMPLES.length ** 2;
}

/** The tops that matter for a play: of some cells and of the free crates. */
function topsOf(loft: Loft, crates: readonly Boxed[], cells: number[]) {
  const { w, ground } = loft;
  const at = (i: number) => [i % w, Math.floor(i / w)] as const;
  const boxes = [
    ...ground.map((z, i) => cellBox(...at(i), -BASE, z)),
    ...crates.map(({ cell, z }) => cellBox(...at(cell), z, z + 1, BOX_INSET)),
  ];
  // A crate with another on it is seen by its sides only.
  const free = crates.flatMap((b, n) =>
    crates.some((o) => o.cell === b.cell && o.z > b.z) ? [] : [n],
  );
  const tops = cells.map((i) => {
    const n = free.find((n) => crates[n]?.cell === i);
    return n === undefined ? i : ground.length + n;
  });
  return { boxes, tops: [...tops, ...free.map((n) => ground.length + n)] };
}

/** Whether the start, the flag or a crate is hidden in the first view. */
function isHidden(loft: Loft): boolean {
  const { boxes, tops } = topsOf(loft, loft.crates, [loft.start, loft.flag]);
  return !tops.every((i) => isSeen(boxes, i, 0));
}

/** Whether its fewest moves can be followed: `seen` does not say "never". */
function canFollow(loft: Loft): boolean {
  const game = gameOf(loft);
  const r = search(game, game.start, SOLVE_BUDGET);
  if (r.kind !== "found") return false;
  // A walk between two changes of the crates is looked at once.
  const walks = new Map<readonly Boxed[], number[]>();
  for (const { at, crates } of replayRoom(game, r.moves).states) {
    walks.set(crates, [...(walks.get(crates) ?? [loft.flag]), at]);
  }
  return [...walks].every(([crates, cells]) => {
    const { boxes, tops } = topsOf(loft, crates, cells);
    return tops.every((i) => [0, 1, 2, 3].some((q) => isSeen(boxes, i, q)));
  });
}

const bestLying = (loft: Loft) =>
  bestTurn(dataOf(loft), {
    turned: lying,
    isLost: (data) => isHidden(parseLoft(data) ?? loft),
    solve: solved,
    seen,
  });

/** Whether there is no way without each of the crates. */
const needsAll = (loft: Loft): boolean =>
  loft.crates.length === 1 ||
  loft.crates.every(({ cell }) => {
    const game = gameOf(without(loft, cell));
    return search(game, game.start, SOLVE_BUDGET).kind === "none";
  });

/** The cells where neither the walker nor a crate can ever be. */
function deadCells(loft: Loft): Set<number> {
  const game = gameOf(loft);
  const dead = new Set(loft.ground.keys());
  const had = new Set([game.key(game.start)]);
  const states = [game.start];
  for (const state of states) {
    for (const cell of [state.at, ...state.crates.map((c) => c.cell)])
      dead.delete(cell);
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
function hasDeadArea({ w, h }: Loft, dead: Set<number>): boolean {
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

/**
 * The room as it is played, the least text over its 8 turns: its dead cells are
 * all the same, whatever their height.
 */
function playOf(loft: Loft, dead: Set<number>): string {
  const ground = loft.ground.map((z, i) => (dead.has(i) ? "?" : z));
  const { items } = dataOf(loft);
  const rows = rowsOf(ground, loft.w);
  const texts = TURNS.map((turn) =>
    canonical(lying({ ground: rows, items }, turn)),
  );
  return texts.sort((a, b) => (a < b ? -1 : 1))[0] ?? "";
}

/** Why the room is not one for `aim`, or undefined when it is. */
function refusal(
  aim: Ranked,
  { data, loft, way, isHome }: Solved & { isHome: boolean },
): string | undefined {
  const { moves, taps, carries } = way;
  if (aim === "easy") {
    if (!isHome) return "hidden";
    if (moves < EASY_MOVES) return "too short";
    return direct(data) ? undefined : "not direct";
  }
  if (aim === "medium") {
    if (direct(data) || moves < MEDIUM.moves[0]) return "too short";
    if (moves > MEDIUM.moves[1] || taps > MEDIUM.taps[1]) return "too long";
    if (taps < MEDIUM.taps[0] || carries < 1) return "too plain";
    return movesAll(loft, moves) ? undefined : "too plain";
  }
  return moves < HARD.moves || taps < HARD.taps ? "too plain" : undefined;
}

/** The room made harder up to `target`, or as far as it goes, not above `most`. */
function harder(
  next: () => number,
  from: Measured<Loft>,
  target: number,
  most: number,
): Loft {
  let [now, best] = [from, from];
  for (let n = 0; n < PACE * (best.effort + 60) && best.effort < target; n++) {
    let tried: Loft | null = now.room;
    for (let k = between(next, [1, 3]); k > 0 && tried; k--) {
      tried = changed(next, tried);
    }
    // A step down is taken too, the smaller the more often: the way up from
    // most rooms leads through an easier one.
    const least = Math.ceil(now.effort + WARMTH * Math.log(next()));
    const found = tried && flagged(tried, least, most);
    if (!found || isHidden(found.room)) continue;
    now = found;
    if (now.effort > best.effort && canFollow(now.room)) best = now;
  }
  return best.room;
}

/** `played`: the rooms given out and known so far, as `playOf` says them. */
const bubble = (played: Set<string>): Generator => ({
  make(next, aim) {
    const shape = SHAPES[aim];
    let from: Measured<Loft> | null = null;
    const target = between(next, shape.target);
    const most = aim === "hard" ? Number.POSITIVE_INFINITY : target;
    for (let n = 0; n < STARTS && !from; n++) {
      from = flagged(draw(next, shape), Number.NEGATIVE_INFINITY, most);
    }
    if (!from) return { no: "no start" };
    const room = harder(next, from, target, most);
    if (idle(dataOf(room))) return { no: "idle" };
    if (!needsAll(room)) return { no: "crate not needed" };
    const counts = lostIn(gameOf(room));
    if (!counts) return { no: "too large" };
    if (aim === "easy" && counts.lost > 0) return { no: "dead end" };
    const dead = deadCells(room);
    if (hasDeadArea(room, dead)) return { no: "dead area" };
    const play = playOf(room, dead);
    if (played.has(play)) return { no: "twin by play" };
    const best = bestLying(room);
    if (!best) return { no: "hidden" };
    const no = refusal(aim, best);
    if (no) return { no };
    played.add(play);
    const { data, loft, way } = best;
    return {
      data,
      effort: effortFrom(way, loft.crates.length),
      facts: {
        size: loft.w,
        crates: loft.crates.length,
        moves: way.moves,
        "taps on crates": way.taps,
        "crates carried over a lower place": way.carries,
        positions: counts.positions,
        "lost positions": counts.lost,
      },
    };
  },
  // By the ground alone: on a small one the same room with its flag a cell
  // further is no new puzzle.
  same(data) {
    const texts = TURNS.map((turn) =>
      canonical(lying(data as RoomData, turn).ground),
    );
    return texts.sort((a, b) => (a < b ? -1 : 1))[0];
  },
  known(data) {
    const loft = parseLoft(data);
    if (loft && lostIn(gameOf(loft))) played.add(playOf(loft, deadCells(loft)));
  },
  effortOf,
});

export const maker = (): Generator => bubble(new Set());
