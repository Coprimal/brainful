// Makes rooms of Magnet: random ground with metal blocks, and the flag on the
// cell that is the most work to get to. No cell counts that one comes to without
// the magnet or without one of the blocks, so the room is a puzzle from the
// start; small changes then make it harder.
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
  HINT_BUDGET,
  type Room,
  type RoomData,
} from "../../src/core/room.ts";
import { direct, idle, seen } from "../../src/core/types/magnet.ts";
import {
  gameOf,
  type Hall,
  hallOf,
  parseHall,
} from "../../src/core/types/magnet-sim.ts";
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
  /** The blocks. */
  signs: string;
  /** One more, laid into a room that needs the others. */
  more?: string;
  /** Blocks of one height laid over the floor. */
  plateaus: Range;
  /** A room is made harder up to an effort, with STOP, drawn from these. */
  target: Range;
};

const SHAPES: Readonly<Record<Ranked, readonly Shape[]>> = {
  easy: [{ side: 4, signs: "+", plateaus: [5, 9], target: [8, 11] }],
  medium: [{ side: 5, signs: "+-", plateaus: [3, 7], target: [26, 34] }],
  hard: [
    { side: 6, signs: "+-", more: "-", plateaus: [4, 9], target: [89, 105] },
    { side: 6, signs: "+-", more: "+", plateaus: [4, 9], target: [89, 105] },
  ],
};

/** A plateau has one of these heights, over a floor of 0. */
const HEIGHTS: readonly number[] = [0, 1, 1, 2, 2, 3, 3];
/** The highest floor a block starts on; it never gets higher. */
const MAX_FOOT = 2;

/** What the size table asks of the fewest moves. */
const EASY_MOVES = 4;
const MEDIUM = { moves: [10, 18], uses: [3, 4] } as const;
const HARD = { moves: 30, uses: 7 } as const;

/** At most this share of the cells may be left out of every play. */
const UNUSED = 0.25;

/** A room that has not taken the third block after so many tries is given up. */
const PLANTING = 300;
/** So many starts are tried for one room. */
const STARTS = 10_000;
/** A room that has not become harder for so many changes is given up. */
const PATIENCE = 2_000;
/** What a stop counts for while a room is made harder: few rooms have one. */
const STOP = 25;
/** How readily a change that makes it easier is taken, in points of effort. */
const WARMTH = 1;

/** `stops`: how often a block flies until another one stops it. */
type Way = { moves: number; uses: number; stops: number };
/** A way to a position, by its index in `queue`. */
type WayTo = Way & { index: number };
/** The positions of a way, the last one first. */
type Walk = { at: number; blocks: Boxed[] }[];
/** A room with its fewest moves. */
type Found = Measured<Hall> & { way: Way; walk: Walk };

// The tables of `firstWays`. Each call fills them anew, and only `walkTo` reads
// them after it, so nothing stays from one room to another.
const SLOTS = 1 << 15;
const table = new Int32Array(SLOTS);
const indexes = new Int32Array(SLOTS);
const queue = new Int32Array(HINT_BUDGET);
const movesTo = new Int16Array(HINT_BUDGET);
/** USE for each use of the magnet, and 1 for each stop. */
const costTo = new Int16Array(HINT_BUDGET);
const USE = 64;
const lastOf = new Int16Array(HINT_BUDGET);
/** 1 for the cells where a flag would have stopped a block, until cleared. */
const isFlown = new Uint8Array(36);
/** The places of a block: 36 cells, its foot from 0 to MAX_FOOT. */
const HEIGHTS_OF_FOOT = MAX_FOOT + 1;
const PLACES = 36 * HEIGHTS_OF_FOOT;

/** The blocks in the number of a position. */
function blocksIn(key: number, count: number): Boxed[] {
  const blocks: Boxed[] = [];
  let rest = Math.floor(key / 36);
  for (; blocks.length < count; rest = Math.floor(rest / PLACES)) {
    const place = rest % PLACES;
    const cell = Math.floor(place / HEIGHTS_OF_FOOT);
    blocks.unshift({ cell, z: place % HEIGHTS_OF_FOOT });
  }
  return blocks;
}

/**
 * For each cell the fewest moves that bring one there, and among those the
 * fewest uses of the magnet, then stops: which of two equal ways is found first
 * hangs on how the room lies. Null above HINT_BUDGET positions. The rules are
 * those of `gameOf`, only faster; `hasForce`: as there. Once it has come to all
 * of `wanted`, if there are any, it ends. A position is one number: the player's
 * cell and the place of each block, those of a kind in order; the largest is
 * below 36 x 108^3, or 2^26.
 */
function firstWays(
  hall: Hall,
  hasForce = true,
  wanted: readonly number[] = [],
): Map<number, WayTo> | null {
  const missing = new Set(wanted);
  const { ground, flag, start } = hall;
  const near = ground.flatMap((_, i) =>
    DIRS.map((dir) => beside(hall, i, dir)),
  );
  const order = [...hall.blocks.keys()].sort(
    (a, b) => Number(hall.isPulled[b]) - Number(hall.isPulled[a]),
  );
  const isPulled = order.map((n) => hall.isPulled[n] === true);
  /** Of the position looked at. */
  const cells = order.map((n) => hall.blocks[n]?.cell ?? 0);
  const feet = order.map((n) => hall.blocks[n]?.z ?? 0);
  const count = order.length;
  const first = new Map<number, WayTo>();
  table.fill(-1);
  let size = 0;
  /** The number of the position with the blocks as they are. */
  const places = cells.map(() => 0);
  const keyOf = (at: number) => {
    for (let n = 0; n < count; n++) {
      const place =
        (cells[n] as number) * HEIGHTS_OF_FOOT + (feet[n] as number);
      // Those of a kind stand side by side, in order.
      let k = n;
      for (; k > 0 && isPulled[k - 1] === isPulled[n]; k--) {
        const before = places[k - 1] as number;
        if (before <= place) break;
        places[k] = before;
      }
      places[k] = place;
    }
    let key = 0;
    for (let n = 0; n < count; n++) key = key * PLACES + (places[n] as number);
    return key * 36 + at;
  };
  /** False when there is no room for a new position. */
  const add = (key: number, moves: number, cost: number, last: number) => {
    let slot = Math.imul(key, 0x9e3779b1) >>> 17;
    for (; table[slot] !== -1; slot = (slot + 1) % SLOTS) {
      if (table[slot] !== key) continue;
      const i = indexes[slot] as number;
      if (movesTo[i] === moves && cost < (costTo[i] as number)) {
        costTo[i] = cost;
        lastOf[i] = last;
      }
      return true;
    }
    if (size === HINT_BUDGET) return false;
    table[slot] = key;
    indexes[slot] = size;
    queue[size] = key;
    movesTo[size] = moves;
    costTo[size] = cost;
    lastOf[size] = last;
    size++;
    return true;
  };
  /** How high one stands on each cell, in the position looked at. */
  const tops = [...ground];
  const top = (cell: number) => tops[cell] as number;
  /** Where the magnet takes a block to, by its number, or null. */
  const drawnTo = (at: number, d: number, level: number) => {
    const beside = near[at * 4 + d] as number;
    for (let cell = beside; cell >= 0; cell = near[cell * 4 + d] as number) {
      let n = count - 1;
      while (n >= 0 && (cells[n] !== cell || feet[n] !== level)) n--;
      if (n < 0) {
        if (top(cell) > level) return null;
        continue;
      }
      if (top(cell) !== level + 1) return null;
      if (isPulled[n]) {
        if (cell === beside || beside === flag) return null;
        isFlown[beside] = 1;
        return { n, to: beside, stops: 0 };
      }
      let to = cell;
      for (;;) {
        const next = near[to * 4 + d] as number;
        if (next < 0 || next === flag || top(next) > level) {
          const isStop = next !== flag && (ground[next] as number) <= level;
          return to === cell ? null : { n, to, stops: isStop ? 1 : 0 };
        }
        to = next;
        isFlown[to] = 1;
      }
    }
    return null;
  };
  add(keyOf(start), 0, 0, -1);
  for (let q = 0; q < size; q++) {
    const key = queue[q] as number;
    const at = key % 36;
    for (const cell of cells) tops[cell] = ground[cell] as number;
    let rest = (key - at) / 36;
    for (let n = count - 1; n >= 0; n--) {
      const place = rest % PLACES;
      rest = (rest - place) / PLACES;
      const foot = place % HEIGHTS_OF_FOOT;
      const cell = (place - foot) / HEIGHTS_OF_FOOT;
      cells[n] = cell;
      feet[n] = foot;
      tops[cell] = Math.max(tops[cell] as number, foot + 1);
    }
    const moves = movesTo[q] as number;
    const cost = costTo[q] as number;
    const [uses, stops] = [Math.floor(cost / USE), cost % USE];
    const old = first.get(at);
    if (!old || (old.moves === moves && cost < old.uses * USE + old.stops)) {
      first.set(at, { moves, uses, stops, index: q });
    }
    if (missing.delete(at) && missing.size === 0) return first;
    const level = top(at);
    for (let d = 0; d < 4; d++) {
      const to = near[at * 4 + d] as number;
      if (
        to >= 0 &&
        canWalk(level, top(to)) &&
        !add(key - at + to, moves + 1, cost, q)
      ) {
        return null;
      }
      const drawn = hasForce ? drawnTo(at, d, level) : null;
      if (!drawn) continue;
      const { n } = drawn;
      const [cell, foot] = [cells[n] as number, feet[n] as number];
      feet[n] = top(drawn.to);
      cells[n] = drawn.to;
      const other = keyOf(at);
      cells[n] = cell;
      feet[n] = foot;
      if (!add(other, moves + 1, cost + USE + drawn.stops, q)) return null;
    }
  }
  return first;
}

/** The positions of the way to `index` that the last `firstWays` has found. */
function walkTo({ blocks }: Hall, index: number): Walk {
  const walk: Walk = [];
  for (let i = index; i !== -1; i = lastOf[i] as number) {
    const key = queue[i] as number;
    walk.push({ at: key % 36, blocks: blocksIn(key, blocks.length) });
  }
  return walk;
}

const effortFrom = ({ moves, uses }: Way, { blocks }: Hall): number =>
  moves + 3 * uses + 5 * (blocks.length - 1);

/** The effort, and STOP more where three blocks have to stop one another. */
const pullOf = (way: Way, hall: Hall): number =>
  effortFrom(way, hall) + (hall.blocks.length > 2 && way.stops > 0 ? STOP : 0);

/** How hard a room is, a whole number, from its fewest moves. */
function effortOf(data: unknown): number {
  const hall = parseHall(data);
  const way = hall && firstWays(hall)?.get(hall.flag);
  if (!way) throw new Error("effortOf: a room without a known way");
  return effortFrom(way, hall);
}

const lying = (data: RoomData, turn: Turn): RoomData =>
  turned(data, ["ground", "items"], turn);

const dataOf = (
  hall: Hall,
  ground: readonly (string | number)[] = hall.ground,
): RoomData => {
  const { w, h, items } = hall;
  const rows = (cells: readonly (string | number)[]) =>
    Array.from({ length: h }, (_, y) =>
      cells.slice(y * w, (y + 1) * w).join(""),
    );
  return { ground: rows(ground), items: rows(items) };
};

/** The room with other ground or things. */
const withParts = (hall: Hall, parts: Partial<Room>): Hall => {
  const room = { ...hall, ...parts };
  const [start, flag] = [room.items.indexOf("S"), room.items.indexOf("F")];
  return hallOf({ ...room, start, flag });
};

const withItem = (hall: Hall, cell: number, item: string): Hall =>
  withParts(hall, {
    items: hall.items.map((c, i) => (i === cell ? item : c)),
  });

/** The room without each of its blocks. */
const withoutEach = (hall: Hall): Hall[] =>
  hall.blocks.map((_, n) => ({
    ...hall,
    blocks: hall.blocks.filter((_, m) => m !== n),
    isPulled: hall.isPulled.filter((_, m) => m !== n),
  }));

/**
 * The room with its flag where the effort is greatest, from `least` to `most`,
 * or null when there is no such place.
 */
function flagged(hall: Hall, least: number, most: number): Found | null {
  const bare = hall.flag < 0 ? hall : withItem(hall, hall.flag, ".");
  // The search with all blocks takes the longest and mostly is not needed.
  const onFoot = firstWays(bare, false);
  let cells = [...bare.items.keys()].filter(
    (cell) => bare.items[cell] === "." && !onFoot?.has(cell),
  );
  isFlown.fill(0);
  for (const other of withoutEach(bare)) {
    if (cells.length === 0) return null;
    const first = firstWays(other, true, cells);
    cells = cells.filter((cell) => first && !first.has(cell));
  }
  if (cells.length === 0) return null;
  const ways = [...(firstWays(bare) ?? [])].flatMap(([flag, way]) => {
    const effort = pullOf(way, bare);
    const isIn = effort >= least && effort <= most;
    return isIn && cells.includes(flag) ? [{ flag, effort }] : [];
  });
  const [best] = ways.sort((a, b) => b.effort - a.effort);
  if (!best) return null;
  const room = withItem(bare, best.flag, "F");
  const way = firstWays(room)?.get(room.flag);
  if (!way) return null;
  const walk = walkTo(room, way.index);
  // No block goes onto the flag, so where one did the ways can be others now.
  if (isFlown[best.flag] === 1) {
    const effort = pullOf(way, room);
    const isNeeded = withoutEach(room).every(
      (other) => firstWays(other, true, [room.flag])?.has(room.flag) === false,
    );
    if (effort < least || effort > most || !isNeeded) return null;
  }
  return { room, effort: pullOf(way, room), way, walk };
}

/** Whether the blocks stand low enough. */
const isSound = ({ blocks }: Hall): boolean =>
  blocks.every(({ z }) => z <= MAX_FOOT);

/** Random ground with a start and its blocks, no flag yet. */
function draw(next: () => number, shape: Shape): Hall | null {
  const { side, signs, plateaus } = shape;
  const ground = new Array<number>(side * side).fill(0);
  for (let n = between(next, plateaus); n > 0; n--) {
    const [w, h] = [between(next, [1, 3]), between(next, [1, 3])];
    const z = HEIGHTS[between(next, [0, HEIGHTS.length - 1])] ?? 0;
    // What is high stands at the back and on the left, where it hides less.
    const place = (most: number) => {
      const [a, b] = [between(next, [0, most]), between(next, [0, most])];
      return z > 1 ? Math.min(a, b) : a;
    };
    const [x, y] = [place(side - w), place(side - h)];
    for (let i = 0; i < w * h; i++) {
      ground[(y + Math.floor(i / w)) * side + x + (i % w)] = z;
    }
  }
  const items = shuffler(next)([...`S${signs}`.padEnd(side * side, ".")]);
  const start = items.indexOf("S");
  const hall = hallOf({ w: side, h: side, ground, items, start, flag: -1 });
  return isSound(hall) ? hall : null;
}

/** The room with one thing changed, or null when that thing cannot be. */
function changed(next: () => number, hall: Hall): Hall | null {
  const { ground, items } = hall;
  const i = between(next, [0, ground.length - 1]);
  let other: Hall;
  if (next() < 0.4) {
    // The start or a block goes to another cell.
    const signs = items.flatMap((c, k) => (".F".includes(c) ? [] : [k]));
    const from = signs[between(next, [0, signs.length - 1])] ?? 0;
    if (!".F".includes(items[i] ?? "")) return null;
    other = withParts(hall, {
      items: items.map((c, k) =>
        k === i ? (items[from] ?? ".") : k === from ? "." : c,
      ),
    });
  } else {
    // Mostly as high as a cell beside it, so that the ground stays calm.
    const by = ground[beside(hall, i, DIRS[between(next, [0, 3])] ?? "U")];
    const z = next() < 0.5 && by !== undefined ? by : between(next, [0, 3]);
    if (z === ground[i]) return null;
    other = withParts(hall, {
      ground: ground.map((old, k) => (k === i ? z : old)),
    });
  }
  return isSound(other) ? other : null;
}

/** Where a top is looked at, as `seenShare` does it: 5 x 5 points. */
const SAMPLES = [0.1, 0.3, 0.5, 0.7, 0.9];
/** How fast the line to the eye rises. */
const RISE = Math.tan((CAMERA * Math.PI) / 180) / STEP;

/**
 * Whether at least half of a box's top can be seen, `quarter` turns of the view
 * from the first one. Says what `seenShare` says, only much faster: a point is
 * hidden when the line from it to the eye goes through another box.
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

/**
 * Whether the tops of these cells, and of those with a block on them, can all be
 * seen from one of these quarters of the view.
 */
function isOpen(
  ground: readonly number[],
  w: number,
  blocks: readonly Boxed[],
  cells: readonly number[],
  quarters: readonly number[],
): boolean {
  const at = (i: number) => [i % w, Math.floor(i / w)] as const;
  const boxes = [
    ...ground.map((z, i) => cellBox(...at(i), -BASE, z)),
    ...blocks.map(({ cell, z }) => cellBox(...at(cell), z, z + 1, BOX_INSET)),
  ];
  const tops = [...ground.keys()];
  for (const [n, { cell, z }] of blocks.entries()) {
    const top = boxes[tops[cell] ?? 0];
    if (top && z + 1 > top.z1) tops[cell] = ground.length + n;
  }
  const all = new Set([...cells, ...blocks.map(({ cell }) => cell)]);
  return [...all].every((cell) =>
    quarters.some((quarter) => isSeen(boxes, tops[cell] ?? 0, quarter)),
  );
}

/** Whether the start, the flag or a block is hidden in the first view. */
const isHidden = ({ ground, w, blocks, start, flag }: Hall): boolean =>
  !isOpen(ground, w, blocks, [start, flag], [0]);

/** Whether its fewest moves can be followed: what `seen` calls not "never". */
function canFollow({ ground, w, flag }: Hall, walk: Walk): boolean {
  // What one walks over while no block moves is looked at once.
  const looks = new Map<string, { blocks: Boxed[]; cells: number[] }>();
  for (const { at, blocks } of walk) {
    const look = blocks.map(({ cell, z }) => `${cell} ${z}`).join();
    const old = looks.get(look)?.cells ?? [flag];
    looks.set(look, { blocks, cells: [...old, at] });
  }
  return [...looks.values()].every(({ blocks, cells }) =>
    isOpen(ground, w, blocks, cells, [0, 1, 2, 3]),
  );
}

/**
 * How many positions there are, how many of them are lost, and the cells that
 * take part: where one comes to, or a block.
 */
function playOf(hall: Hall) {
  const game = gameOf(hall);
  const cells = new Set<number>();
  const counts = lostIn({
    ...game,
    key: (s) => {
      cells.add(s.at);
      for (const { cell } of s.blocks) cells.add(cell);
      return game.key(s);
    },
  });
  return counts && { ...counts, cells };
}

/** Whether too much of the room, or a whole side of it, is in no play. */
function isLarge({ w, h }: Hall, cells: ReadonlySet<number>): boolean {
  const xs = new Set([...cells].map((i) => i % w));
  const ys = new Set([...cells].map((i) => Math.floor(i / w)));
  return xs.size < w || ys.size < h || w * h - cells.size > UNUSED * w * h;
}

/** Whether the room can be followed as it lies, an easy one without a dead end. */
const isFair = ({ room, walk }: Found, aim: Ranked): boolean =>
  !isHidden(room) &&
  canFollow(room, walk) &&
  (aim !== "easy" || lostIn(gameOf(room))?.lost === 0);

/** The room turned so that it is fair, or null when no turn is. */
function fairTurn(from: Found | null, aim: Ranked): Found | null {
  if (!from) return null;
  for (const turn of TURNS) {
    const room = parseHall(lying(dataOf(from.room), turn));
    const way = room && !isHidden(room) && firstWays(room)?.get(room.flag);
    if (!way) continue;
    const found = { ...from, room, walk: walkTo(room, way.index) };
    if (isFair(found, aim)) return found;
  }
  return null;
}

/** The cells that blocks come to or fly over on a way. */
function flownOver({ room: { w }, walk }: Found): number[] {
  return walk.flatMap(({ blocks }, i) =>
    (walk[i + 1]?.blocks ?? []).flatMap(({ cell: from }, n) => {
      const by = (blocks[n]?.cell ?? from) - from;
      const step = Math.sign(by) * (by % w === 0 ? w : 1);
      const length = by === 0 ? 0 : by / step;
      return Array.from({ length }, (_, k) => from + (k + 1) * step);
    }),
  );
}

/**
 * A random room that needs all its blocks, or null. Drawn with two at most and
 * then given the third: a room that needs three hardly comes by chance.
 */
function planted(
  next: () => number,
  aim: Ranked,
  shape: Shape,
  most: number,
): Found | null {
  const drawn = draw(next, shape);
  const room = fairTurn(drawn && flagged(drawn, 0, most), aim);
  if (!room) return null;
  if (!shape.more) return room;
  // There it may stop another block.
  const flown = flownOver(room);
  for (let tries = 0; tries < PLANTING; tries++) {
    const other = changed(next, room.room) ?? room.room;
    const cell = flown[between(next, [0, flown.length - 1])] ?? -1;
    if (!".F".includes(other.items[cell] ?? "")) continue;
    const more = withItem(other, cell, shape.more);
    const found = isSound(more) ? flagged(more, 0, most) : null;
    // Few rooms have a stop, and it hardly comes by a small change.
    const fair = found && found.way.stops > 0 && fairTurn(found, aim);
    if (fair) return fair;
  }
  return null;
}

/**
 * The room with fewer edges in its ground, where that takes nothing from the
 * effort: what the climb leaves behind is rough, and only some of it matters.
 */
function calmed(aim: Ranked, from: Found, most: number): Hall {
  let best = from;
  let isNew = true;
  while (isNew) {
    isNew = false;
    for (const i of from.room.ground.keys()) {
      const { ground } = best.room;
      const beside4 = DIRS.map((dir) => ground[beside(best.room, i, dir)]);
      const edges = (z?: number) => beside4.filter((o) => o !== z).length;
      for (const z of beside4) {
        if (z === undefined || edges(z) >= edges(ground[i])) continue;
        const room = withParts(best.room, {
          ground: ground.map((old, k) => (k === i ? z : old)),
        });
        const found = isSound(room) && flagged(room, best.effort, most);
        if (!found || !isFair(found, aim)) continue;
        [best, isNew] = [found, true];
        break;
      }
    }
  }
  return best.room;
}

/** The room made harder up to `target`, or as far as it goes. */
function harder(
  next: () => number,
  aim: Ranked,
  from: Found,
  target: number,
): Found {
  let [now, best] = [from, from];
  for (let tries = 0; tries < PATIENCE && best.effort < target; tries++) {
    let tried: Hall | null = now.room;
    for (let k = between(next, [1, 3]); k > 0 && tried; k--) {
      tried = changed(next, tried);
    }
    // A step down is taken too, the smaller the more often: the way up from
    // most rooms leads through an easier one.
    const least = now.effort + WARMTH * Math.log(next());
    const found = tried && flagged(tried, least, target);
    if (!found || !isFair(found, aim)) continue;
    now = found;
    if (now.effort > best.effort) [best, tries] = [now, 0];
  }
  return best;
}

type Solved = { data: RoomData; hall: Hall; way: Way };

const bestLying = (hall: Hall) =>
  bestTurn<RoomData, Solved>(dataOf(hall), {
    turned: lying,
    isLost: (data) => isHidden(parseHall(data) ?? hall),
    solve: (data) => {
      const room = parseHall(data);
      const way = room && firstWays(room)?.get(room.flag);
      return way ? { data, hall: room, way } : null;
    },
    seen,
  });

/** Why a way is none for a hard room, or undefined when it is. */
function tooEasy({ moves, uses, stops }: Way): string | undefined {
  if (moves < HARD.moves || uses < HARD.uses) return "too short";
  return stops > 0 ? undefined : "too plain";
}

/** Why the room is not one for `aim`, or undefined when it is. */
function refusal(
  aim: Ranked,
  solved: Solved & { isHome: boolean },
): string | undefined {
  const { data, way, isHome } = solved;
  const { moves, uses } = way;
  if (aim === "easy") {
    if (!isHome) return "hidden";
    if (moves < EASY_MOVES) return "too short";
    return direct(data) && uses === 1 ? undefined : "not direct";
  }
  if (direct(data)) return "too short";
  if (aim === "medium") {
    if (moves < MEDIUM.moves[0] || uses < MEDIUM.uses[0]) return "too short";
    return moves > MEDIUM.moves[1] || uses > MEDIUM.uses[1]
      ? "too long"
      : undefined;
  }
  return tooEasy(way);
}

const PROMPTS: Readonly<Record<Ranked, string>> = {
  easy: "Move the metal block with your magnet and use it as a step. Reach the flag.",
  medium:
    "Move the metal blocks with your magnet and use them as steps. Reach the flag.",
  hard: "Move the metal blocks with your magnet and use them as steps. Reach the flag.",
};

/**
 * Random numbers for one room, begun with four of `seed` (sfc32). The numbers of
 * every try lie on one ring of 2^32, and a room takes up to millions of them:
 * taken from there, two tries run into each other and make the same room.
 */
function ownRandom(seed: () => number): () => number {
  let [a = 0, b = 0, c = 0, d = 0] = Array.from(
    { length: 4 },
    () => seed() * 2 ** 32,
  );
  return () => {
    const sum = (a + b + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (((c << 21) | (c >>> 11)) + sum) | 0;
    return (sum >>> 0) / 2 ** 32;
  };
}

/**
 * The ground in its least turn. On a small one the same ground with its flag a
 * cell further is hardly another room.
 */
const groundOf = (data: RoomData): string =>
  TURNS.map((turn) => lying(data, turn).ground.join()).sort()[0] ?? "";

/**
 * What stands in the room, in its least turn: the start, the flag and the
 * blocks. With the same of these another ground mostly plays alike.
 */
const furnitureOf = (data: RoomData): string =>
  TURNS.map((turn) => lying(data, turn).items.join()).sort()[0] ?? "";

/** `given`: the grounds and the furniture of the rooms given out and known. */
const magnet = (given: Set<string>): Generator => ({
  make(seed, aim) {
    const next = ownRandom(seed);
    const shapes = SHAPES[aim];
    const shape = shapes[between(next, [0, shapes.length - 1])] as Shape;
    const target = between(next, shape.target);
    let from: Found | null = null;
    for (let n = 0; n < STARTS && !from; n++) {
      from = planted(next, aim, shape, target);
    }
    if (!from) return { no: "no start" };
    const made = harder(next, aim, from, target);
    // What comes after this takes as long as the climb.
    const poor = aim === "hard" && tooEasy(made.way);
    if (poor) return { no: poor };
    const room = calmed(aim, made, target);
    if (idle(dataOf(room))) return { no: "idle" };
    const play = playOf(room);
    if (!play) return { no: "too large" };
    if (isLarge(room, play.cells)) return { no: "unused ground" };
    const best = bestLying(room);
    if (!best) return { no: "hidden" };
    const no = refusal(aim, best);
    if (no) return { no };
    const { data, hall, way } = best;
    const ground = groundOf(data);
    const furniture = furnitureOf(data);
    if (given.has(ground)) return { no: "known ground" };
    if (given.has(furniture)) return { no: "same furniture" };
    given.add(ground).add(furniture);
    return {
      data,
      effort: effortFrom(way, hall),
      prompt: PROMPTS[aim],
      facts: {
        size: hall.w,
        blocks: hall.blocks.length,
        moves: way.moves,
        "uses of the magnet": way.uses,
        positions: play.positions,
        "lost positions": play.lost,
        "unused cells": hall.ground.length - play.cells.size,
      },
    };
  },
  same(data) {
    // Ground that is in no play makes no other room.
    const hall = parseHall(data) as Hall;
    const cells = playOf(hall)?.cells;
    const ground = hall.ground.map((z, i) => (cells?.has(i) ? z : "x"));
    const room = dataOf(hall, ground);
    const texts = TURNS.map((turn) => canonical(lying(room, turn)));
    return texts.sort((a, b) => (a < b ? -1 : 1))[0];
  },
  known(data) {
    const room = data as RoomData;
    given.add(groundOf(room)).add(furnitureOf(room));
  },
  effortOf,
});

export const maker = (): Generator => magnet(new Set());
