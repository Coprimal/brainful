// Makes rooms of On Rails: random ground, blocks on rails that keep clear of it,
// and the flag on the cell that is the most work to get to. No cell counts that
// one comes to without each of the blocks, so the room is a puzzle from the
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
  beside,
  canWalk,
  DIRS,
  replayRoom,
} from "../../src/core/room.ts";
import {
  direct,
  idle,
  type RailsData,
  seen,
  solution,
} from "../../src/core/types/rails.ts";
import {
  blocksOf,
  blockUnder,
  gameOf,
  MAX_LONG,
  MAX_RISE,
  parseYard,
  type Rail,
  type RailPart,
  type Way as RailWay,
  WAYS,
  type Yard,
  yardOf,
} from "../../src/core/types/rails-sim.ts";
import { shuffler, TURNS, type Turn, turnCell } from "../../src/core/vary.ts";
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
  blocks: number;
  gems: number;
  /** Blocks of one height laid over the floor. */
  plateaus: Range;
  /** A room is made harder up to an effort, with PULL, drawn from these. */
  target: Range;
};

const SHAPES: Readonly<Record<Ranked, readonly Shape[]>> = {
  easy: [{ side: 4, blocks: 1, gems: 0, plateaus: [5, 9], target: [11, 14] }],
  medium: [
    { side: 5, blocks: 3, gems: 1, plateaus: [3, 6], target: [58, 78] },
    { side: 6, blocks: 3, gems: 1, plateaus: [3, 8], target: [58, 78] },
    { side: 5, blocks: 4, gems: 1, plateaus: [3, 6], target: [63, 83] },
    { side: 6, blocks: 4, gems: 1, plateaus: [3, 8], target: [63, 83] },
  ],
  hard: [{ side: 6, blocks: 4, gems: 2, plateaus: [3, 8], target: [140, 170] }],
};

/** A plateau has one of these heights, over a floor of 0. */
const HEIGHTS: readonly number[] = [0, 1, 2, 2, 3, 3];
/** The highest foot of a block. */
const MAX_FOOT = 2;

/** What the size table asks of the fewest moves. */
const EASY_MOVES = 4;
const MEDIUM = { taps: [5, 11], rides: 2 } as const;
const HARD = { taps: 14, rides: 4 } as const;

/** Rails tried on one ground; most ground takes each within ten. */
const MOST_LAID = 200;

/** At most this share of the cells may be left out of every play. */
const UNUSED = 0.25;

/** So many starts are tried for one room. */
const STARTS = 20_000;
/**
 * A room that has not become harder for so many changes is given up. With 1,000
 * a hard one that is kept takes twice as long: most stand still for thousands.
 */
const PATIENCE = 4_000;
/** The same for a room that has not taken one more block. */
const PLANTING = 1_000;
/** What a tap counts for more while a room is made harder: few rooms have many. */
const PULL = 4;
/** How readily a change that makes it easier is taken, in points of effort. */
const WARMTH = 1;

type Way = { moves: number; taps: number };
/** A way to a position, by the number of this. */
type WayTo = Way & { key: number };

/** How a room stands with some blocks at their other ends, bit by bit. */
type Stand = {
  /** How high one stands on each cell, and on which block, or -1. */
  tops: number[];
  under: number[];
  /** Whether another block keeps each one from starting, by itself or ridden. */
  isHeld: boolean[];
  isRideHeld: boolean[];
};

function standOf({ ground, rails }: Yard, gone: number): Stand {
  const tops = [...ground];
  const under = ground.map(() => -1);
  const ends = rails.map(({ stops }, n) => {
    const end = stops[(gone >> n) & 1 ? stops.length - 1 : 0];
    if (end && end.z + 1 > (tops[end.cell] ?? 0)) {
      tops[end.cell] = end.z + 1;
      under[end.cell] = n;
    }
    return end;
  });
  const isStopped = (n: number, isRide: boolean) =>
    rails[n]?.stops.some(
      (stop) =>
        stop !== ends[n] &&
        ends.some(
          (b, m) =>
            m !== n &&
            b?.cell === stop.cell &&
            (b.z === stop.z || (isRide && b.z > stop.z)),
        ),
    ) ?? true;
  return {
    tops,
    under,
    isHeld: rails.map((_, n) => isStopped(n, false)),
    isRideHeld: rails.map((_, n) => isStopped(n, true)),
  };
}

// The tables of `firstWays`. Each call fills them anew, and only `walkTo` reads
// them after it, so nothing stays from one room to another.
/** 36 cells, 5 blocks and 2 gems. */
const SLOTS = 36 << 7;
const movesTo = new Int16Array(SLOTS);
const tapsTo = new Int16Array(SLOTS);
const lastOf = new Int16Array(SLOTS);
const queue = new Int16Array(SLOTS);

/**
 * For each cell the fewest moves that bring one there with every gem, and the
 * fewest taps among them: which of two equal ways is found first hangs on how
 * the room lies. The rules are those of `gameOf`, only faster; `hasTaps`: as
 * there. A position is one number: a cell, a bit for each block that is at its
 * other end and a bit for each gem taken.
 */
function firstWays(yard: Yard, hasTaps = true): Map<number, WayTo> {
  const { ground, rails, gems, start } = yard;
  const size = ground.length;
  const places = size << rails.length;
  const near = ground.flatMap((_, i) =>
    DIRS.map((dir) => beside(yard, i, dir)),
  );
  const gemAt = ground.map((_, i) => {
    const gem = gems.indexOf(i);
    return gem < 0 ? 0 : 1 << gem;
  });
  /** For each block a bit, on the cells that its rail crosses. */
  const crossed = ground.map(() => 0);
  for (const [n, { stops }] of rails.entries()) {
    for (const { cell } of stops)
      crossed[cell] = (crossed[cell] ?? 0) | (1 << n);
  }
  const ends = rails.map(({ stops }) => [
    stops[0]?.cell ?? 0,
    stops.at(-1)?.cell ?? 0,
  ]);
  const stands: Stand[] = [];
  const all = (1 << gems.length) - 1;
  const first = new Map<number, WayTo>();
  movesTo.fill(-1, 0, places << gems.length);
  let count = 0;
  const add = (key: number, moves: number, taps: number, last: number) => {
    const known = movesTo[key];
    if (known === -1) queue[count++] = key;
    else if (known !== moves || taps >= (tapsTo[key] as number)) return;
    movesTo[key] = moves;
    tapsTo[key] = taps;
    lastOf[key] = last;
  };
  add(start, 0, 0, -1);
  for (let q = 0; q < count; q++) {
    const key = queue[q] as number;
    const place = key % places;
    const at = place % size;
    const gone = (place - at) / size;
    const moves = movesTo[key] as number;
    const taps = tapsTo[key] as number;
    if (key - place === all * places) {
      const old = first.get(at);
      if (!old || (old.moves === moves && taps < old.taps)) {
        first.set(at, { moves, taps, key });
      }
    }
    stands[gone] ??= standOf(yard, gone);
    const { tops, under, isHeld, isRideHeld } = stands[gone];
    const from = tops[at] as number;
    for (let d = 0; d < 4; d++) {
      const to = near[at * 4 + d] as number;
      if (to < 0 || !canWalk(from, tops[to] as number)) continue;
      const taken = ((key - place) / places) | (gemAt[to] as number);
      add(to + size * gone + places * taken, moves + 1, taps, key);
    }
    for (let n = 0; hasTaps && n < rails.length; n++) {
      const isRide = under[at] === n;
      const isOver = (((crossed[at] as number) >> n) & 1) === 1;
      if (isRide ? isRideHeld[n] : isHeld[n] || isOver) continue;
      const isBack = (gone >> n) & 1;
      const to = isRide ? (ends[n]?.[1 - isBack] ?? at) : at;
      const turned = size * (isBack ? -(1 << n) : 1 << n);
      add(key - at + to + turned, moves + 1, taps + 1, key);
    }
  }
  return first;
}

/** The positions of the way to `key` that the last `firstWays` has found. */
function walkTo({ ground, rails }: Yard, key: number) {
  const size = ground.length;
  const walk: { at: number; gone: number }[] = [];
  for (let k = key; k !== -1; k = lastOf[k] as number) {
    const place = k % (size << rails.length);
    walk.push({ at: place % size, gone: Math.floor(place / size) });
  }
  return walk;
}

const effortFrom = ({ moves, taps }: Way, { gems, rails }: Yard): number =>
  moves + 2 * taps + 5 * (Math.max(0, gems.length - 1) + rails.length - 1);

/** How hard a room is, a whole number, from its fewest moves. */
function effortOf(data: unknown): number {
  const yard = parseYard(data);
  const way = yard && firstWays(yard).get(yard.flag);
  if (!way) throw new Error("effortOf: a room without a way");
  return effortFrom(way, yard);
}

/** The cell beside the middle one of 3x3 cells that each way leads to. */
const POINTS = { U: [1, 0], D: [1, 2], L: [0, 1], R: [2, 1] } as const;

function turnedWay(way: RailWay, turn: Turn): RailWay {
  if (way === "^") return way;
  const [x, y] = POINTS[way];
  const to = turnCell({ x, y }, 3, 3, turn);
  return (
    DIRS.find((d) => POINTS[d][0] === to.x && POINTS[d][1] === to.y) ?? way
  );
}

function lying(data: RailsData, turn: Turn): RailsData {
  const [w, h] = [data.ground[0]?.length ?? 0, data.ground.length];
  const rails = data.rails.map((rail) => ({
    ...rail,
    ...turnCell(rail, w, h, turn),
    dir: turnedWay(rail.dir, turn),
  }));
  return { ...turned(data, ["ground", "items"], turn), rails };
}

const partOf = ({ w }: Yard, { dir, stops }: Rail): RailPart => {
  const [{ cell, z } = { cell: 0, z: 0 }] = stops;
  const [x, y] = [cell % w, Math.floor(cell / w)];
  return { x, y, z, dir, len: stops.length - 1 };
};

const dataOf = (
  yard: Yard,
  ground: readonly (string | number)[] = yard.ground,
): RailsData => {
  const { w, h, items, rails } = yard;
  const rows = (cells: readonly (string | number)[]) =>
    Array.from({ length: h }, (_, y) =>
      cells.slice(y * w, (y + 1) * w).join(""),
    );
  return {
    ground: rows(ground),
    items: rows(items),
    rails: rails.map((rail) => partOf(yard, rail)),
  };
};

/** The room with other things on the same ground. */
const withItems = (yard: Yard, items: string[]): Yard => ({
  ...yard,
  items,
  start: items.indexOf("S"),
  flag: items.indexOf("F"),
  gems: items.flatMap((c, i) => (c === "G" ? [i] : [])),
});

const withItem = (yard: Yard, cell: number, item: string): Yard =>
  withItems(
    yard,
    yard.items.map((c, i) => (i === cell ? item : c)),
  );

/** Whether every rail keeps clear of the floor, the gems and the start. */
function isSound({ ground, items, start, rails }: Yard): boolean {
  const firsts = rails.map(({ stops }) => stops[0]?.cell ?? start);
  return (
    new Set([start, ...firsts]).size === rails.length + 1 &&
    rails.every(({ stops }) =>
      stops.every(
        ({ cell, z }) => z >= (ground[cell] ?? 0) && items[cell] !== "G",
      ),
    )
  );
}

/**
 * The room with its flag where the effort is greatest, from `least` to `most`,
 * or null when there is no such place.
 */
function flagged(
  yard: Yard,
  least: number,
  most: number,
): Measured<Yard> | null {
  const room = yard.flag < 0 ? yard : withItem(yard, yard.flag, ".");
  const { rails } = room;
  const crossed = rails.flatMap(({ stops }) => stops.map((s) => s.cell));
  // The search without a tap is short and mostly leaves no cell.
  const onFoot = firstWays(room, false);
  const isOpen = room.items.map(
    (c, i) => c === "." && !crossed.includes(i) && !onFoot.has(i),
  );
  if (!isOpen.includes(true)) return null;
  let ways = [...firstWays(room)].flatMap(([flag, way]) => {
    const effort = effortFrom(way, room) + PULL * way.taps;
    return isOpen[flag] && effort >= least && effort <= most
      ? [{ flag, effort }]
      : [];
  });
  for (let n = 0; n < rails.length && ways.length > 0; n++) {
    const others = { ...room, rails: rails.filter((_, m) => m !== n) };
    const first = firstWays(others);
    ways = ways.filter(({ flag }) => !first.has(flag));
  }
  const [best] = ways.sort((a, b) => b.effort - a.effort);
  if (!best) return null;
  return { room: withItem(room, best.flag, "F"), effort: best.effort };
}

/** The rail of `part`, or null where it does not fit into the room. */
function laidAs(room: Yard, part: RailPart): Rail | null {
  const { z, dir, len } = part;
  const most = dir === "^" ? Math.min(MAX_RISE, MAX_FOOT - z) : MAX_LONG;
  if (z < 0 || z > MAX_FOOT || len < 1 || len > most) return null;
  const [rail] = yardOf(room, [part]).rails;
  return rail?.stops.length === len + 1 && isSound({ ...room, rails: [rail] })
    ? rail
    : null;
}

/** A rail somewhere over the ground, or null where it does not fit. */
function laid(next: () => number, room: Yard): Rail | null {
  const cell = between(next, [0, room.ground.length - 1]);
  const dir = WAYS[between(next, [0, WAYS.length - 1])] ?? "U";
  const floor = room.ground[cell] ?? 0;
  if (floor > MAX_FOOT) return null;
  const z = next() < 0.5 ? floor : between(next, [floor, MAX_FOOT]);
  const len = between(next, [1, dir === "^" ? MAX_RISE : MAX_LONG]);
  const [x, y] = [cell % room.w, Math.floor(cell / room.w)];
  return laidAs(room, { x, y, z, dir, len });
}

/** The rail a cell or a step further, longer or shorter, or null. */
function shifted(next: () => number, room: Yard, rail: Rail): Rail | null {
  const part = partOf(room, rail);
  const key = (["x", "y", "z", "len"] as const)[between(next, [0, 3])] ?? "x";
  const other = { ...part, [key]: part[key] + (next() < 0.5 ? 1 : -1) };
  const isOn =
    other.x >= 0 && other.y >= 0 && other.x < room.w && other.y < room.h;
  return isOn ? laidAs(room, other) : null;
}

/** Random ground with a start, its gems and its blocks, no flag yet. */
function draw(next: () => number, shape: Shape): Yard | null {
  const { side, blocks, gems, plateaus } = shape;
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
  const signs = `S${"G".repeat(gems)}`.padEnd(side * side, ".");
  const items = shuffler(next)([...signs]);
  let room = withItems(
    {
      w: side,
      h: side,
      ground,
      items,
      start: 0,
      flag: -1,
      gems: [],
      rails: [],
    },
    items,
  );
  for (let tries = 0; room.rails.length < blocks; tries++) {
    if (tries > MOST_LAID) return null;
    const rail = laid(next, room);
    const more = rail && { ...room, rails: [...room.rails, rail] };
    if (more && isSound(more)) room = more;
  }
  return room;
}

/** The room with one thing changed, or null when that thing cannot be. */
function changed(next: () => number, yard: Yard): Yard | null {
  const { ground, items, rails } = yard;
  const kind = next();
  const i = between(next, [0, ground.length - 1]);
  let other: Yard;
  if (kind < 0.35) {
    const n = between(next, [0, rails.length - 1]);
    const old = rails[n];
    const rail =
      old && next() < 0.5 ? shifted(next, yard, old) : laid(next, yard);
    if (!rail) return null;
    other = { ...yard, rails: rails.map((r, m) => (m === n ? rail : r)) };
  } else if (kind < 0.6) {
    // The start or a gem goes to another cell.
    const signs = items.flatMap((c, k) => (".F".includes(c) ? [] : [k]));
    const from = signs[between(next, [0, signs.length - 1])] ?? 0;
    if (!".F".includes(items[i] ?? "")) return null;
    other = withItems(
      yard,
      items.map((c, k) =>
        k === i ? (items[from] ?? ".") : k === from ? "." : c,
      ),
    );
  } else {
    // Mostly as high as a cell beside it, so that the ground stays calm.
    const by = ground[beside(yard, i, DIRS[between(next, [0, 3])] ?? "U")];
    const z = next() < 0.5 && by !== undefined ? by : between(next, [0, 3]);
    if (z === ground[i]) return null;
    other = { ...yard, ground: ground.map((old, k) => (k === i ? z : old)) };
  }
  return isSound(other) ? other : null;
}

/** Where a top is looked at, as `seenShare` does it: 5 x 5 points. */
const SAMPLES = [0.1, 0.3, 0.5, 0.7, 0.9];
/** Where the eye is, for each quarter turn of the view. */
const EYES = [0, 1, 2, 3].map((quarter) => {
  const angle = ((HOME_ANGLE + 90 * quarter) * Math.PI) / 180;
  return [Math.sin(angle), Math.cos(angle)] as const;
});
/** How fast the line to the eye rises. */
const RISE = Math.tan((CAMERA * Math.PI) / 180) / STEP;

/**
 * Whether at least half of a box's top can be seen, `quarter` turns of the view
 * from the first one. Says what `seenShare` says, only much faster: a point is
 * hidden when the line from it to the eye goes through another box.
 */
function isSeen(boxes: readonly Box[], i: number, quarter: number): boolean {
  const { x0, x1, y0, y1, z1: z } = boxes[i] as Box;
  const [sin, cos] = EYES[quarter] as (typeof EYES)[number];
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

/** Whether the tops of cells and of all blocks show, the blocks as in `gone`. */
function isOpen(
  yard: Yard,
  gone: number,
  cells: readonly number[],
  quarters: readonly number[],
): boolean {
  const { w, ground, rails } = yard;
  const at = (i: number) => [i % w, Math.floor(i / w)] as const;
  const { under } = standOf(yard, gone);
  const blocks = blocksOf(
    yard,
    rails.map((_, n) => ((gone >> n) & 1) === 1),
  );
  const boxes = [
    ...ground.map((z, i) => cellBox(...at(i), -BASE, z)),
    ...blocks.map(({ cell, z }) => cellBox(...at(cell), z, z + 1, BOX_INSET)),
  ];
  const tops = cells.map((i) => {
    const n = under[i] ?? -1;
    return n < 0 ? i : ground.length + n;
  });
  return [...tops, ...rails.map((_, n) => ground.length + n)].every((i) =>
    quarters.some((quarter) => isSeen(boxes, i, quarter)),
  );
}

/** Whether the start, the flag, a gem or a block is hidden in the first view. */
const isHidden = (yard: Yard): boolean =>
  !isOpen(yard, 0, [yard.start, yard.flag, ...yard.gems], [0]);

/** Whether its fewest moves can be followed: what `seen` calls not "never". */
function canFollow(yard: Yard): boolean {
  const { flag, gems } = yard;
  const walks = new Map<number, number[]>();
  const way = firstWays(yard).get(flag);
  if (!way) return false;
  for (const { at, gone } of walkTo(yard, way.key)) {
    walks.set(gone, [...(walks.get(gone) ?? [flag, ...gems]), at]);
  }
  return [...walks].every(([gone, cells]) =>
    isOpen(yard, gone, [...new Set(cells)], [0, 1, 2, 3]),
  );
}

/**
 * How many positions there are, how many of them are lost, and the cells that
 * take part: where one comes to, or a block.
 */
function playOf(yard: Yard) {
  const game = gameOf(yard);
  const cells = new Set(
    yard.rails.flatMap(({ stops }) => stops.map((stop) => stop.cell)),
  );
  const counts = lostIn({
    ...game,
    key: (s) => {
      cells.add(s.at);
      return game.key(s);
    },
  });
  return counts && { ...counts, cells };
}

/**
 * A random room that needs all its blocks. Drawn with two of them and then given
 * one after the other: a room that needs four comes once in 10,000 draws.
 */
function planted(next: () => number, shape: Shape, most: number) {
  const isGood = (found: Measured<Yard> | null) =>
    found !== null && isFair(found.room);
  const few = { ...shape, blocks: Math.min(2, shape.blocks) };
  const drawn = draw(next, few);
  let room = drawn && flagged(drawn, 0, most);
  if (!isGood(room)) return null;
  for (let tries = 0; room && room.room.rails.length < shape.blocks; tries++) {
    if (tries > PLANTING) return null;
    const other = changed(next, room.room);
    const rail = other && laid(next, other);
    if (!rail) continue;
    const more = { ...other, rails: [...other.rails, rail] };
    const found: Measured<Yard> | null = isSound(more)
      ? flagged(more, 0, most)
      : null;
    if (isGood(found)) [room, tries] = [found, 0];
  }
  return room;
}

/** Whether too much of the room, or a whole side of it, is in no play. */
function isLarge({ w, h }: Yard, cells: ReadonlySet<number>): boolean {
  const xs = new Set([...cells].map((i) => i % w));
  const ys = new Set([...cells].map((i) => Math.floor(i / w)));
  return xs.size < w || ys.size < h || w * h - cells.size > UNUSED * w * h;
}

/** Whether the room can be followed as it lies, and each gem costs moves. */
function isFair(yard: Yard): boolean {
  const own = firstWays(yard).get(yard.flag);
  if (!own || isHidden(yard) || !canFollow(yard)) return false;
  return yard.gems.every((gem) => {
    const way = firstWays(withItem(yard, gem, ".")).get(yard.flag);
    return way !== undefined && way.moves < own.moves;
  });
}

/**
 * The room with fewer edges in its ground, where that takes nothing from the
 * effort: what the climb leaves behind is rough, and only some of it matters.
 */
function calmed(from: Measured<Yard>, most: number): Yard {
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
        const room = {
          ...best.room,
          ground: ground.map((old, k) => (k === i ? z : old)),
        };
        const found = isSound(room) && flagged(room, best.effort, most);
        if (!found || !isFair(found.room)) continue;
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
  from: Measured<Yard>,
  target: number,
): Measured<Yard> {
  let [now, best] = [from, from];
  for (let tries = 0; tries < PATIENCE && best.effort < target; tries++) {
    let tried: Yard | null = now.room;
    for (let k = between(next, [1, 3]); k > 0 && tried; k--) {
      tried = changed(next, tried);
    }
    // A step down is taken too, the smaller the more often: the way up from
    // most rooms leads through an easier one.
    const least = now.effort + WARMTH * Math.log(next());
    const found = tried && flagged(tried, least, target);
    if (!found || !isFair(found.room)) continue;
    now = found;
    if (now.effort > best.effort) [best, tries] = [now, 0];
  }
  return best;
}

type Solved = { data: RailsData; yard: Yard; way: Way };

const bestLying = (yard: Yard) =>
  bestTurn<RailsData, Solved>(dataOf(yard), {
    turned: lying,
    isLost: (data) => isHidden(parseYard(data) ?? yard),
    solve: (data) => {
      const room = parseYard(data);
      const way = room && firstWays(room).get(room.flag);
      return way ? { data, yard: room, way } : null;
    },
    seen,
  });

/** How many taps of the way take the player along. */
function ridesOf({ data, yard }: Solved): number {
  const moves = solution(data)?.moves ?? "";
  const { states } = replayRoom(gameOf(yard), moves);
  return [...moves].filter((c, n) => {
    const state = states[n];
    if (!state || c < "1" || c > "5") return false;
    const blocks = blocksOf(yard, state.gone);
    return blockUnder(yard, blocks, state.at) === Number(c) - 1;
  }).length;
}

/** Whether a room that is not easy has too few or too many taps. */
function offTable(aim: "medium" | "hard", { taps }: Way): string | undefined {
  if (taps < (aim === "medium" ? MEDIUM.taps[0] : HARD.taps))
    return "too short";
  return aim === "medium" && taps > MEDIUM.taps[1] ? "too long" : undefined;
}

/** Why the room is not one for `aim`, or undefined when it is. */
function refusal(
  aim: Ranked,
  { data, way, isHome }: Solved & { isHome: boolean },
  rides: number,
): string | undefined {
  const { moves, taps } = way;
  if (aim === "easy") {
    if (!isHome) return "hidden";
    if (moves < EASY_MOVES) return "too short";
    if (!direct(data) || taps > 1) return "not direct";
    return rides === 1 ? undefined : "not as its prompt says";
  }
  if (direct(data)) return "too short";
  const isPlain = rides < (aim === "medium" ? MEDIUM : HARD).rides;
  return offTable(aim, way) ?? (isPlain ? "too plain" : undefined);
}

const PROMPTS: Readonly<Record<Ranked, string>> = {
  easy: "Ride the block along its rail to reach the flag.",
  medium:
    "Move the blocks along their rails. Take the gem, then reach the flag.",
  hard: "Move the blocks along their rails. Take the gems, then reach the flag.",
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
const groundOf = (data: RailsData): string =>
  TURNS.map((turn) => lying(data, turn).ground.join()).sort()[0] ?? "";

/**
 * What stands in the room, in its least turn: the start, the flag, the gems
 * and the rails, but not how high they are. With the same of these another
 * ground mostly plays alike.
 */
const furnitureOf = (data: RailsData): string =>
  TURNS.map((turn) => {
    const { items, rails } = lying(data, turn);
    const ways = rails.map(({ x, y, dir, len }) => `${x} ${y} ${dir} ${len}`);
    return [...items, ...ways.sort()].join();
  }).sort()[0] ?? "";

/** `given`: the grounds and the furniture of the rooms given out and known. */
const rails = (given: Set<string>): Generator => ({
  make(seed, aim) {
    const next = ownRandom(seed);
    const shapes = SHAPES[aim];
    const shape = shapes[between(next, [0, shapes.length - 1])] as Shape;
    const target = between(next, shape.target);
    let from: Measured<Yard> | null = null;
    for (let n = 0; n < STARTS && !from; n++) {
      from = planted(next, shape, target);
    }
    if (!from) return { no: "no start" };
    const made = harder(next, from, target);
    // What comes after this takes as long as the climb.
    const climbed = firstWays(made.room).get(made.room.flag);
    const poor = aim !== "easy" && climbed && offTable(aim, climbed);
    if (poor) return { no: poor };
    const room = calmed(made, target);
    if (idle(dataOf(room))) return { no: "idle" };
    const play = playOf(room);
    if (!play) return { no: "too large" };
    if (aim === "easy" && play.lost > 0) return { no: "dead end" };
    if (isLarge(room, play.cells)) return { no: "unused ground" };
    const best = bestLying(room);
    if (!best) return { no: "hidden" };
    const rides = ridesOf(best);
    const no = refusal(aim, best, rides);
    if (no) return { no };
    const { data, yard, way } = best;
    const ground = groundOf(data);
    const furniture = furnitureOf(data);
    if (given.has(ground)) return { no: "known ground" };
    if (given.has(furniture)) return { no: "same furniture" };
    given.add(ground).add(furniture);
    return {
      data,
      effort: effortFrom(way, yard),
      prompt: PROMPTS[aim],
      facts: {
        size: yard.w,
        blocks: yard.rails.length,
        gems: yard.gems.length,
        moves: way.moves,
        taps: way.taps,
        rides,
        positions: play.positions,
        "lost positions": play.lost,
        "unused cells": yard.ground.length - play.cells.size,
      },
    };
  },
  same(data) {
    // Ground that is in no play makes no other room.
    const yard = parseYard(data) as Yard;
    const cells = playOf(yard)?.cells;
    const ground = yard.ground.map((z, i) => (cells?.has(i) ? z : "x"));
    const seenRoom = dataOf(yard, ground);
    const texts = TURNS.map((turn) => {
      const { rails, ...rest } = lying(seenRoom, turn);
      return canonical({ ...rest, rails: rails.map(canonical).sort() });
    });
    return texts.sort((a, b) => (a < b ? -1 : 1))[0];
  },
  known(data) {
    const room = data as RailsData;
    given.add(groundOf(room)).add(furnitureOf(room));
  },
  effortOf,
});

export const maker = (): Generator => rails(new Set());
