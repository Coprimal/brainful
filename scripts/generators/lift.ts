// Makes rooms of Lifts: random ground with crates, plates and lifts, and the flag
// on the cell that is the most work to get to. No cell counts that one comes to
// without each of the crates and the lifts, so the room is a puzzle from the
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
  replayRoom,
} from "../../src/core/room.ts";
import {
  direct,
  idle,
  type LiftData,
  seen,
  solution,
} from "../../src/core/types/lift.ts";
import {
  floorOf,
  gameOf,
  type Hall,
  hallOf,
  parseHall,
} from "../../src/core/types/lift-sim.ts";
import { relabel, shuffler, TURNS, type Turn } from "../../src/core/vary.ts";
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
  up: 1 | 2;
  /** What is laid, one after the other, into a room with a crate and a lift. */
  more: readonly string[];
  /** Blocks of one height laid over the floor. */
  plateaus: Range;
  /** A room is made harder up to an effort drawn from these. */
  target: Range;
};

const SHAPES: Readonly<Record<Ranked, readonly Shape[]>> = {
  easy: [{ side: 4, up: 1, more: [], plateaus: [5, 9], target: [8, 11] }],
  medium: [{ side: 5, up: 1, more: ["P"], plateaus: [3, 7], target: [16, 24] }],
  hard: [
    { side: 5, up: 2, more: ["B", "qQ"], plateaus: [3, 7], target: [55, 75] },
    { side: 6, up: 2, more: ["B", "qQ"], plateaus: [6, 12], target: [55, 75] },
  ],
};

/** A plateau has one of these heights, over a floor of 0. */
const HEIGHTS: readonly number[] = [0, 1, 1, 2, 2, 3, 3];
/** The highest floor a crate starts on, and the highest place of a lift. */
const MAX_FOOT = 2;
const MAX_LIFTED = 3;

/** What the size table asks of the fewest moves. */
const EASY_MOVES = 4;
const MEDIUM_MOVES: Range = [10, 17];
const HARD_MOVES = 25;

/** At most this share of the cells may be left out of every play. */
const UNUSED = 0.25;

/** A room that has not taken the next parts after so many tries is given up. */
const PLANTING = 1_000;
/** So many draws are tried for one room: one in some thousands is a start. */
const STARTS = 20_000;
/** A room that has not become harder for so many changes is given up. */
const PATIENCE = 2_000;
/** How readily a change that makes it easier is taken, in points of effort. */
const WARMTH = 1;

type Way = { moves: number; presses: number };
/** A way to a position, by the number of this. */
type WayTo = Way & { key: number };

// The tables of `firstWays`. Each call fills them anew, and only `walkTo` reads
// them after it, so nothing stays from one room to another.
/** 36 cells for the player and for each of two crates. */
const SLOTS = 36 ** 3;
const movesTo = new Int16Array(SLOTS);
const pressesTo = new Int16Array(SLOTS);
const lastOf = new Int32Array(SLOTS);
const queue = new Int32Array(HINT_BUDGET);

/**
 * For each cell the fewest moves that bring one there, and the fewest times a
 * plate goes down among them: which of two equal ways is found first hangs on
 * how the room lies. Null above HINT_BUDGET positions or two crates. The rules
 * are those of `gameOf`, only faster. A position is one number: the cells of
 * the player and of the crates, the lower one first; the heights follow from
 * them.
 */
function firstWays(hall: Hall): Map<number, WayTo> | null {
  const { ground, flag, up, pairs, crates, start } = hall;
  if (crates.length > 2) return null;
  const size = ground.length;
  const near = ground.flatMap((_, i) =>
    DIRS.map((dir) => beside(hall, i, dir)),
  );
  /** For each cell a bit for the pair whose plate, or lift, is there. */
  const plates = ground.map((_, i) =>
    pairs.reduce((bits, p, n) => bits | (p.plate === i ? 1 << n : 0), 0),
  );
  const lifts = ground.map((_, i) =>
    pairs.reduce((bits, p, n) => bits | (p.lifts.includes(i) ? 1 << n : 0), 0),
  );
  const isTwo = crates.length > 1;
  const first = new Map<number, WayTo>();
  movesTo.fill(-1, 0, size ** (crates.length + 1));
  let count = 0;
  const numberOf = (at: number, a: number, b: number) =>
    at + size * (Math.min(a, b) + (isTwo ? size * Math.max(a, b) : 0));
  /** False when there is no room for a new position. */
  const add = (key: number, moves: number, presses: number, last: number) => {
    const known = movesTo[key];
    if (known === -1) {
      if (count === HINT_BUDGET) return false;
      queue[count++] = key;
    } else if (known !== moves || presses >= (pressesTo[key] as number)) {
      return true;
    }
    movesTo[key] = moves;
    pressesTo[key] = presses;
    lastOf[key] = last;
    return true;
  };
  const [one = 0, two = size] = crates.map(({ cell }) => cell);
  // Without a crate, or a second one, its place is a cell that is not there.
  const none = crates.length === 0;
  add(numberOf(start, none ? 0 : one, two), 0, 0, -1);
  for (let q = 0; q < count; q++) {
    const key = queue[q] as number;
    const at = key % size;
    const a = none ? size : Math.floor(key / size) % size;
    const b = isTwo ? Math.floor(key / size / size) : size;
    const moves = movesTo[key] as number;
    const presses = pressesTo[key] as number;
    const old = first.get(at);
    if (!old || (old.moves === moves && presses < old.presses)) {
      first.set(at, { moves, presses, key });
    }
    const held = (plates[a] ?? 0) | (plates[b] ?? 0);
    const down = held | (plates[at] as number);
    const top = (cell: number) =>
      (ground[cell] as number) +
      ((lifts[cell] as number) & down ? up : 0) +
      (a === cell ? 1 : 0) +
      (b === cell ? 1 : 0);
    const from = top(at);
    for (let d = 0; d < 4; d++) {
      const to = near[at * 4 + d] as number;
      if (to < 0) continue;
      const high = top(to);
      if (!canWalk(from, high)) continue;
      const behind =
        high > from && (a === to || b === to)
          ? (near[to * 4 + d] as number)
          : -1;
      const isPush = behind >= 0 && behind !== flag && top(behind) <= from;
      const a1 = isPush && a === to ? behind : a;
      const b1 = isPush && a !== to ? behind : b;
      const now =
        (plates[to] as number) | (plates[a1] ?? 0) | (plates[b1] ?? 0);
      const pressed = presses + (now & ~down ? 1 : 0);
      const other = numberOf(to, none ? 0 : a1, b1);
      if (!add(other, moves + 1, pressed, key)) return null;
    }
  }
  return first;
}

/** The positions of the way to `key` that the last `firstWays` has found. */
function walkTo({ ground, crates }: Hall, key: number) {
  const size = ground.length;
  const walk: { at: number; cells: number[] }[] = [];
  for (let k = key; k !== -1; k = lastOf[k] as number) {
    const cells = crates.map((_, n) => Math.floor(k / size ** (n + 1)) % size);
    walk.push({ at: k % size, cells });
  }
  return walk;
}

const effortFrom = ({ moves, presses }: Way, { crates, pairs }: Hall) =>
  moves + 3 * presses + 5 * (crates.length - 1 + pairs.length - 1);

/** How hard a room is, a whole number, from its fewest moves. */
function effortOf(data: unknown): number {
  const hall = parseHall(data);
  const way = hall && firstWays(hall)?.get(hall.flag);
  if (!way) throw new Error("effortOf: a room without a known way");
  return effortFrom(way, hall);
}

const lying = (data: LiftData, turn: Turn): LiftData =>
  turned(data, ["ground", "items"], turn);

const dataOf = (
  hall: Hall,
  ground: readonly (string | number)[] = hall.ground,
): LiftData => {
  const { w, h, items, up } = hall;
  const rows = (cells: readonly (string | number)[]) =>
    Array.from({ length: h }, (_, y) =>
      cells.slice(y * w, (y + 1) * w).join(""),
    );
  return { ground: rows(ground), items: rows(items), up };
};

/** The room with other ground or things. */
const withParts = (hall: Hall, parts: Partial<Room>): Hall => {
  const room = { ...hall, ...parts };
  const [start, flag] = [room.items.indexOf("S"), room.items.indexOf("F")];
  return hallOf({ ...room, start, flag }, hall.up);
};

const withItem = (hall: Hall, cell: number, item: string): Hall =>
  withParts(hall, {
    items: hall.items.map((c, i) => (i === cell ? item : c)),
  });

/** The room without each of its crates and each of its lifts. */
const withoutEach = (hall: Hall): Hall[] => [
  ...hall.crates.map((crate) => ({
    ...hall,
    crates: hall.crates.filter((other) => other !== crate),
  })),
  ...hall.pairs.flatMap(({ lifts }) =>
    lifts.map((lift) => ({
      ...hall,
      pairs: hall.pairs.map((pair) => ({
        ...pair,
        lifts: pair.lifts.filter((cell) => cell !== lift),
      })),
    })),
  ),
];

/**
 * The room with its flag where the effort is greatest, from `least` to `most`,
 * or null when there is no such place.
 */
function flagged(
  hall: Hall,
  least: number,
  most: number,
): Measured<Hall> | null {
  const bare = hall.flag < 0 ? hall : withItem(hall, hall.flag, ".");
  let ways = [...(firstWays(bare) ?? [])].flatMap(([flag, way]) => {
    const effort = effortFrom(way, bare);
    const isIn = effort >= least && effort <= most;
    return bare.items[flag] === "." && isIn ? [{ flag, effort }] : [];
  });
  for (const other of withoutEach(bare)) {
    if (ways.length === 0) return null;
    const first = firstWays(other);
    ways = ways.filter(({ flag }) => first && !first.has(flag));
  }
  const [best] = ways.sort((a, b) => b.effort - a.effort);
  if (!best) return null;
  // No crate goes onto the flag, so with it the ways can be others.
  const room = withItem(bare, best.flag, "F");
  const way = firstWays(room)?.get(room.flag);
  const effort = way ? effortFrom(way, room) : 0;
  const isNeeded = withoutEach(room).every(
    (other) => firstWays(other)?.has(room.flag) === false,
  );
  return way && effort >= least && effort <= most && isNeeded
    ? { room, effort }
    : null;
}

/** Whether the crates and the lifts stand low enough. */
const isSound = ({ ground, crates, pairs, up }: Hall): boolean =>
  crates.every(({ z }) => z <= MAX_FOOT) &&
  pairs.every(({ lifts }) =>
    lifts.every((cell) => (ground[cell] ?? 0) + up <= MAX_LIFTED),
  );

/** Random ground with a start, a crate, a plate and a lift, no flag yet. */
function draw(next: () => number, shape: Shape): Hall | null {
  const { side, plateaus, up } = shape;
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
  const items = shuffler(next)([..."SBpP".padEnd(side * side, ".")]);
  const start = items.indexOf("S");
  const hall = hallOf({ w: side, h: side, ground, items, start, flag: -1 }, up);
  return isSound(hall) ? hall : null;
}

/** The room with one thing changed, or null when that thing cannot be. */
function changed(next: () => number, hall: Hall): Hall | null {
  const { ground, items } = hall;
  const i = between(next, [0, ground.length - 1]);
  let other: Hall;
  if (next() < 0.4) {
    // The start, a crate, a plate or a lift goes to another cell.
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
 * Whether the tops of these cells, and of those with a crate on them, can all be
 * seen from one of these quarters of the view.
 */
function isOpen(
  ground: readonly number[],
  w: number,
  crates: readonly Boxed[],
  cells: readonly number[],
  quarters: readonly number[],
): boolean {
  const at = (i: number) => [i % w, Math.floor(i / w)] as const;
  const boxes = [
    ...ground.map((z, i) => cellBox(...at(i), -BASE, z)),
    ...crates.map(({ cell, z }) => cellBox(...at(cell), z, z + 1, BOX_INSET)),
  ];
  const tops = [...ground.keys()];
  for (const [n, { cell, z }] of crates.entries()) {
    const top = boxes[tops[cell] ?? 0];
    if (top && z + 1 > top.z1) tops[cell] = ground.length + n;
  }
  const all = new Set([...cells, ...crates.map(({ cell }) => cell)]);
  return [...all].every((cell) =>
    quarters.some((quarter) => isSeen(boxes, tops[cell] ?? 0, quarter)),
  );
}

/** The cells to be seen all the time: the flag, the plates and the lifts. */
const marksOf = ({ flag, pairs }: Hall): number[] => [
  flag,
  ...pairs.flatMap(({ plate, lifts }) => [plate, ...lifts]),
];

/** Whether something that must be seen is hidden in the first view. */
const isHidden = (hall: Hall): boolean => {
  const { ground, w, crates, start } = hall;
  return !isOpen(ground, w, crates, [start, ...marksOf(hall)], [0]);
};

/** Whether its fewest moves can be followed: what `seen` calls not "never". */
function canFollow(hall: Hall): boolean {
  const way = firstWays(hall)?.get(hall.flag);
  if (!way) return false;
  // What one walks over while nothing else moves is looked at once.
  const looks = new Map<
    string,
    { floor: number[]; crates: Boxed[]; cells: number[] }
  >();
  for (const { at, cells } of walkTo(hall, way.key)) {
    const placed = cells.map((cell) => ({ cell, z: 0 }));
    const floor = floorOf(hall, { at, crates: placed });
    // Of two on one cell the second stands on the first.
    const crates = cells.map((cell, n) => {
      const isSecond = cells.indexOf(cell) < n;
      return { cell, z: (floor[cell] ?? 0) + (isSecond ? 1 : 0) };
    });
    const look = `${cells} ${floor}`;
    const old = looks.get(look)?.cells ?? marksOf(hall);
    looks.set(look, { floor, crates, cells: [...old, at] });
  }
  return [...looks.values()].every(({ floor, crates, cells }) =>
    isOpen(floor, hall.w, crates, cells, [0, 1, 2, 3]),
  );
}

/**
 * How many positions there are, how many of them are lost, and the cells that
 * take part: where one comes to, or a crate.
 */
function playOf(hall: Hall) {
  const game = gameOf(hall);
  const cells = new Set(
    hall.pairs.flatMap(({ plate, lifts }) => [plate, ...lifts]),
  );
  const counts = lostIn({
    ...game,
    key: (s) => {
      cells.add(s.at);
      for (const { cell } of s.crates) cells.add(cell);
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
const isFair = (hall: Hall, aim: Ranked): boolean =>
  !isHidden(hall) &&
  canFollow(hall) &&
  (aim !== "easy" || lostIn(gameOf(hall))?.lost === 0);

/** The room turned so that it is fair, or null when no turn is. */
function fairTurn(from: Measured<Hall> | null, aim: Ranked) {
  if (!from) return null;
  for (const turn of TURNS) {
    const room = parseHall(lying(dataOf(from.room), turn));
    if (room && isFair(room, aim)) return { ...from, room };
  }
  return null;
}

/**
 * The room with more parts on free cells, or null where they do not fit. A lift
 * goes where it can take one to a cell that one does not come to without it.
 */
function withMore(next: () => number, hall: Hall, signs: string): Hall | null {
  const { ground, up } = hall;
  const first = firstWays(hall);
  const isStep = (cell: number) =>
    first?.has(cell) &&
    DIRS.some((dir) => {
      const to = beside(hall, cell, dir);
      const high = (ground[cell] ?? 0) + up;
      return to >= 0 && !first.has(to) && canWalk(high, ground[to] ?? 0);
    });
  const items = [...hall.items];
  for (const sign of signs) {
    const isLift = "PQ".includes(sign);
    const free = items.flatMap((c, i) =>
      ".F".includes(c) && (!isLift || isStep(i)) ? [i] : [],
    );
    const cell = free[between(next, [0, free.length - 1])];
    if (cell === undefined) return null;
    items[cell] = sign;
  }
  const more = withParts(hall, { items });
  return isSound(more) ? more : null;
}

/**
 * A random room that needs all its parts, or null. Drawn with a crate and a lift
 * and then given the others: a room that needs them all hardly comes by chance.
 */
function planted(
  next: () => number,
  aim: Ranked,
  shape: Shape,
  most: number,
): Measured<Hall> | null {
  const drawn = draw(next, shape);
  let room = fairTurn(drawn && flagged(drawn, 0, most), aim);
  if (!room) return null;
  for (const signs of shape.more) {
    let found: Measured<Hall> | null = null;
    for (let tries = 0; !found; tries++) {
      if (tries > PLANTING) return null;
      const other = changed(next, room.room) ?? room.room;
      const more = withMore(next, other, signs);
      if (!more) continue;
      found = fairTurn(flagged(more, 0, most), aim);
    }
    room = found;
  }
  return room;
}

/**
 * The room with fewer edges in its ground, where that takes nothing from the
 * effort: what the climb leaves behind is rough, and only some of it matters.
 */
function calmed(aim: Ranked, from: Measured<Hall>, most: number): Hall {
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
        if (!found || !isFair(found.room, aim)) continue;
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
  from: Measured<Hall>,
  target: number,
): Hall {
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
    if (!found || !isFair(found.room, aim)) continue;
    now = found;
    if (now.effort > best.effort) [best, tries] = [now, 0];
  }
  return calmed(aim, best, target);
}

type Solved = { data: LiftData; hall: Hall; way: Way };

const bestLying = (hall: Hall) =>
  bestTurn<LiftData, Solved>(dataOf(hall), {
    turned: lying,
    isLost: (data) => isHidden(parseHall(data) ?? hall),
    solve: (data) => {
      const room = parseHall(data);
      const way = room && firstWays(room)?.get(room.flag);
      return way ? { data, hall: room, way } : null;
    },
    seen,
  });

/** Whether the way ends with a crate on the plate. */
function endsHeld({ data, hall }: Solved): boolean {
  const moves = solution(data)?.moves ?? "";
  const last = replayRoom(gameOf(hall), moves).states.at(-1);
  return hall.pairs.every(({ plate }) =>
    last?.crates.some(({ cell }) => cell === plate),
  );
}

/** Whether a crate stands on a plate and is a step too, now or later. */
function hasBothUses({ data, hall }: Solved): boolean {
  const moves = solution(data)?.moves ?? "";
  const { states } = replayRoom(gameOf(hall), moves);
  return hall.crates.some((_, n) => {
    const places = states.map(({ at, crates }) => ({ at, crate: crates[n] }));
    const isWeight = places.some(({ crate }) =>
      hall.pairs.some(({ plate }) => plate === crate?.cell),
    );
    return isWeight && places.some(({ at, crate }) => at === crate?.cell);
  });
}

/** Why the room is not one for `aim`, or undefined when it is. */
function refusal(
  aim: Ranked,
  solved: Solved & { isHome: boolean },
): string | undefined {
  const { data, way, isHome } = solved;
  const { moves, presses } = way;
  if (aim === "easy") {
    if (!isHome) return "hidden";
    if (moves < EASY_MOVES) return "too short";
    if (!direct(data) || presses > 1) return "not direct";
    return endsHeld(solved) ? undefined : "no crate on the plate";
  }
  if (direct(data)) return "too short";
  if (aim === "medium") {
    if (moves < MEDIUM_MOVES[0]) return "too short";
    return moves > MEDIUM_MOVES[1] ? "too long" : undefined;
  }
  if (moves < HARD_MOVES) return "too short";
  return hasBothUses(solved) ? undefined : "no crate with two uses";
}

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
const groundOf = (data: LiftData): string =>
  TURNS.map((turn) => lying(data, turn).ground.join()).sort()[0] ?? "";

/** The room with its two pairs called the other way round. */
const swapped = (data: LiftData): LiftData => ({
  ...data,
  items: data.items.map(relabel([..."pPqQ"], [..."qQpP"])),
});

/**
 * What stands in the room, in its least turn: the start, the flag, the crates,
 * the plates and the lifts. With the same of these another ground mostly plays
 * alike.
 */
const furnitureOf = (data: LiftData): string =>
  [data, swapped(data)]
    .flatMap((room) => TURNS.map((turn) => lying(room, turn).items.join()))
    .sort()[0] ?? "";

/** `given`: the grounds and the furniture of the rooms given out and known. */
const lift = (given: Set<string>): Generator => ({
  make(seed, aim) {
    const next = ownRandom(seed);
    const shapes = SHAPES[aim];
    const shape = shapes[between(next, [0, shapes.length - 1])] as Shape;
    const target = between(next, shape.target);
    let from: Measured<Hall> | null = null;
    for (let n = 0; n < STARTS && !from; n++) {
      from = planted(next, aim, shape, target);
    }
    if (!from) return { no: "no start" };
    const room = harder(next, aim, from, target);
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
      facts: {
        size: hall.w,
        crates: hall.crates.length,
        plates: hall.pairs.length,
        lifts: hall.pairs.flatMap(({ lifts }) => lifts).length,
        moves: way.moves,
        "times a plate is held": way.presses,
        positions: play.positions,
        "lost positions": play.lost,
        "unused cells": hall.ground.length - play.cells.size,
      },
    };
  },
  same(data) {
    // Ground that is in no play makes no other room, nor which pair is which.
    const hall = parseHall(data) as Hall;
    const cells = playOf(hall)?.cells;
    const ground = hall.ground.map((z, i) => (cells?.has(i) ? z : "x"));
    const room = dataOf(hall, ground);
    const texts = [room, swapped(room)].flatMap((one) =>
      TURNS.map((turn) => canonical(lying(one, turn))),
    );
    return texts.sort((a, b) => (a < b ? -1 : 1))[0];
  },
  known(data) {
    const room = data as LiftData;
    given.add(groundOf(room)).add(furnitureOf(room));
  },
  effortOf,
});

export const maker = (): Generator => lift(new Set());
