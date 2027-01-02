// Makes rooms of Glide: random cliffs with fans and gems, and the flag on the
// cell that is the most work to get to. No cell counts that one comes to on foot
// or without one of the fans, so the room is a puzzle from the start; small
// changes then make it harder.
import { canonical } from "../../src/core/canonical.ts";
import { CAMERA, HOME_ANGLE, STEP } from "../../src/core/iso.ts";
import type { Ranked } from "../../src/core/level.ts";
import {
  beside,
  canWalk,
  DIRS,
  type Room,
  type RoomData,
  replayRoom,
} from "../../src/core/room.ts";
import { direct, idle, seen, solution } from "../../src/core/types/wind.ts";
import {
  type Cliff,
  cliffOf,
  gameOf,
  glideOf,
  isFan,
  LIFT,
  MAX_GEMS,
  nowOf,
  parseCliff,
} from "../../src/core/types/wind-sim.ts";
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
  /** The fans that blow at first and those that stand still, and the gems. */
  signs: string;
  /** Blocks of one height laid over the floor. */
  plateaus: Range;
  /** A room is made harder up to an effort drawn from these. */
  target: Range;
};

const SHAPES: Readonly<Record<Ranked, readonly Shape[]>> = {
  easy: [{ side: 4, signs: "WG", plateaus: [5, 9], target: [7, 11] }],
  medium: [{ side: 5, signs: "WWGG", plateaus: [3, 7], target: [32, 40] }],
  hard: [{ side: 6, signs: "WWOOGGG", plateaus: [5, 10], target: [68, 85] }],
};

/** A plateau has one of these heights, over a floor of 0. */
const HEIGHTS: readonly number[] = [0, 1, 2, 2, 3, 3];

/** What the size table asks of the fewest moves. */
const EASY_MOVES = 4;
const MEDIUM = { moves: [10, 17], glides: [5, 6] } as const;
const HARD = { moves: 20, glides: 9 } as const;

/** At most this share of the cells may be left out of every play. */
const UNUSED = 0.25;

/** So many starts are tried for one room. */
const STARTS = 100_000;
/** A room that has not become harder for so many changes is given up. */
const PATIENCE = 300;
/** How readily a change that makes it easier is taken, in points of effort. */
const WARMTH = 1;

type Way = { moves: number; glides: number };

// The tables of `firstWays`. Each call fills them anew, so nothing stays from one
// room to another.
/** 36 cells, the fans as at first or the other way round, and the gems. */
const SLOTS = (2 * 36) << MAX_GEMS;
const movesTo = new Int16Array(SLOTS);
const glidesTo = new Int16Array(SLOTS);
const queue = new Int16Array(SLOTS);

/**
 * For each cell the fewest moves that bring one there with every gem, and the
 * fewest glides among them: which of two equal ways is found first hangs on how
 * the room lies. The rules are those of `gameOf`, only faster; `hasAir`: as
 * there. A position is one number: a cell, later by the number of cells when the
 * fans have taken turns, and a bit for each gem taken.
 */
function firstWays(cliff: Cliff, hasAir = true): Map<number, Way> {
  const { ground, gems, start, fans, still } = cliff;
  const size = ground.length;
  const places = 2 * size;
  const floor = (cell: number) => ground[cell] as number;
  const blows = ground.map((_, i) => hasAir && fans.includes(i));
  const others = ground.map((_, i) => hasAir && still.includes(i));
  const canSwap = still.length > 0;
  /** Where a glide ends, or -1 when there is none that way. */
  const glideTo = (
    at: number,
    d: (typeof DIRS)[number],
    isSwapped: boolean,
  ) => {
    const now = isSwapped ? others : blows;
    const isAloft = now[at] === true;
    let z = floor(at) + (isAloft ? LIFT : 0);
    let next = beside(cliff, at, d);
    if (next < 0 || (!isAloft && floor(next) > z - 2)) return -1;
    // Off a fan the others take over before one gets anywhere.
    const air = isAloft && canSwap ? (isSwapped ? blows : others) : now;
    for (let cell = at; ; next = beside(cliff, cell, d)) {
      if (next < 0 || floor(next) > z) return cell === at ? -1 : cell;
      cell = next;
      z = Math.max(z - 1, floor(cell));
      if (air[cell] || z === floor(cell)) return cell;
    }
  };
  /** For each place where its moves lead: the place, and 1 for a glide. */
  const steps: number[][] = [];
  const stepsFrom = (place: number) => {
    const at = place % size;
    const isSwapped = place >= size;
    const isAloft = (isSwapped ? others : blows)[at] === true;
    const all: number[] = [];
    for (const dir of DIRS) {
      const end = hasAir ? glideTo(at, dir, isSwapped) : -1;
      const to = beside(cliff, at, dir);
      const side = (isAloft && canSwap) !== isSwapped ? size : 0;
      if (end >= 0) all.push(end + side, 1);
      else if (!isAloft && to >= 0 && canWalk(floor(at), floor(to))) {
        all.push(to + side, 0);
      }
    }
    return all;
  };
  const gemAt = ground.map((_, i) => {
    const gem = gems.indexOf(i);
    return gem < 0 ? 0 : 1 << gem;
  });
  const all = (1 << gems.length) - 1;
  const first = new Map<number, Way>();
  movesTo.fill(-1, 0, places << gems.length);
  movesTo[start] = 0;
  glidesTo[start] = 0;
  queue[0] = start;
  for (let [q, count] = [0, 1]; q < count; q++) {
    const from = queue[q] as number;
    const place = from % places;
    const taken = (from - place) / places;
    const moves = movesTo[from] as number;
    const glides = glidesTo[from] as number;
    if (taken === all) {
      const old = first.get(place % size);
      if (!old || (old.moves === moves && glides < old.glides)) {
        first.set(place % size, { moves, glides });
      }
    }
    steps[place] ??= stepsFrom(place);
    const next = steps[place];
    for (let k = 0; k < next.length; k += 2) {
      const to = next[k] as number;
      const more = glides + (next[k + 1] as number);
      const key = to + places * (taken | (gemAt[to % size] as number));
      if (movesTo[key] === -1) {
        movesTo[key] = moves + 1;
        glidesTo[key] = more;
        queue[count++] = key;
      } else if (movesTo[key] === moves + 1) {
        glidesTo[key] = Math.min(glidesTo[key] as number, more);
      }
    }
  }
  return first;
}

const fansOf = ({ fans, still }: Cliff): number[] => [...fans, ...still];

const effortFrom = ({ moves, glides }: Way, cliff: Cliff): number =>
  moves + 3 * glides + 5 * (fansOf(cliff).length - 1);

/** How hard a room is, a whole number, from its fewest moves. */
function effortOf(data: unknown): number {
  const cliff = parseCliff(data);
  const way = cliff && firstWays(cliff).get(cliff.flag);
  if (!way) throw new Error("effortOf: a room without a way");
  return effortFrom(way, cliff);
}

const lying = (data: RoomData, turn: Turn): RoomData =>
  turned(data, ["ground", "items"], turn);

const dataOf = ({
  w,
  h,
  ground,
  items,
}: Pick<Cliff, "w" | "h"> & {
  ground: readonly (string | number)[];
  items: readonly string[];
}): RoomData => {
  const rows = (cells: readonly (string | number)[]) =>
    Array.from({ length: h }, (_, y) =>
      cells.slice(y * w, (y + 1) * w).join(""),
    );
  return { ground: rows(ground), items: rows(items) };
};

/** The room with other things on the same ground. */
const withItems = (cliff: Cliff, items: string[]): Cliff =>
  cliffOf({
    ...cliff,
    items,
    start: items.indexOf("S"),
    flag: items.indexOf("F"),
  });

const withItem = (cliff: Cliff, cell: number, item: string): Cliff =>
  withItems(
    cliff,
    cliff.items.map((c, i) => (i === cell ? item : c)),
  );

/**
 * How many positions there are, how many of them are lost, and the cells that
 * take part: where one comes to, or flies over.
 */
function playOf(cliff: Cliff) {
  const game = gameOf(cliff);
  const cells = new Set([cliff.start]);
  const counts = lostIn({
    ...game,
    moves: (s) => {
      const now = nowOf(cliff, s);
      for (const dir of DIRS)
        for (const { cell } of glideOf(now, s.at, dir) ?? []) cells.add(cell);
      const moves = game.moves(s);
      for (const { state } of moves) cells.add(state.at);
      return moves;
    },
  });
  return counts && { ...counts, cells };
}

/** The room with a fan, by its number, as nothing but floor. */
function withoutFan(cliff: Cliff, n: number): Cliff {
  const gone = fansOf(cliff)[n];
  const others = (cells: readonly number[]) => cells.filter((c) => c !== gone);
  return { ...cliff, fans: others(cliff.fans), still: others(cliff.still) };
}

/**
 * The room with its flag where the effort is greatest, from `least` to `most`,
 * or null when there is no such place.
 */
function flagged(
  cliff: Cliff,
  least: number,
  most: number,
): Measured<Cliff> | null {
  const room = cliff.flag < 0 ? cliff : withItem(cliff, cliff.flag, ".");
  let ways = [...firstWays(room)].flatMap(([flag, way]) => {
    const effort = effortFrom(way, room);
    const isIn = effort >= least && effort <= most;
    return room.items[flag] === "." && isIn ? [{ flag, effort }] : [];
  });
  for (let n = -1; n < fansOf(room).length && ways.length > 0; n++) {
    const first =
      n < 0 ? firstWays(room, false) : firstWays(withoutFan(room, n));
    ways = ways.filter(({ flag }) => !first.has(flag));
  }
  const [best] = ways.sort((a, b) => b.effort - a.effort);
  if (!best) return null;
  return { room: withItem(room, best.flag, "F"), effort: best.effort };
}

/** Random ground with a start, its fans and its gems, no flag yet. */
function draw(next: () => number, { side, signs, plateaus }: Shape): Cliff {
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
  return cliffOf({ w: side, h: side, ground, items, start, flag: -1 });
}

/** The room with one thing changed, or null when that thing cannot be. */
function changed(next: () => number, cliff: Cliff): Cliff | null {
  const { ground, items } = cliff;
  const i = between(next, [0, ground.length - 1]);
  if (next() < 0.4) {
    // The start, a fan or a gem goes to another cell.
    const signs = items.flatMap((c, k) => (".F".includes(c) ? [] : [k]));
    const from = signs[between(next, [0, signs.length - 1])] ?? 0;
    if (!".F".includes(items[i] ?? "")) return null;
    return withItems(
      cliff,
      items.map((c, k) =>
        k === i ? (items[from] ?? ".") : k === from ? "." : c,
      ),
    );
  }
  // Mostly as high as a cell beside it, so that the ground stays calm.
  const other = beside(cliff, i, DIRS[between(next, [0, 3])] ?? "U");
  const z = next() < 0.5 && other >= 0 ? ground[other] : between(next, [0, 3]);
  if (z === undefined || z === ground[i]) return null;
  return { ...cliff, ground: ground.map((old, k) => (k === i ? z : old)) };
}

/** Where a cell's top is looked at, as `seenShare` does it: 5 x 5 points. */
const SAMPLES = [0.1, 0.3, 0.5, 0.7, 0.9];
/** More than any two cells differ in height. */
const TALLEST = 4;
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
      for (let [x, y, z] = [0, 0, 0]; z < TALLEST; ) {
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

/**
 * Whether at least half of a cell's floor can be seen, `quarter` turns of the
 * view from the first one. Says what `seenShare` says, only much faster.
 */
function isSeen(
  { w, h, ground }: Pick<Room, "w" | "h" | "ground">,
  cell: number,
  quarter: number,
): boolean {
  const [x, y] = [cell % w, Math.floor(cell / w)];
  const floor = ground[cell] as number;
  const lines = LINES[quarter] ?? [];
  const open = lines.filter((line) =>
    line.every((over) => {
      const [i, j] = [x + over.x, y + over.y];
      if (i < 0 || j < 0 || i >= w || j >= h) return true;
      const high = ground[j * w + i] as number;
      return high - floor <= over.z;
    }),
  );
  return 2 * open.length >= lines.length;
}

/** Whether the start, the flag, a fan or a gem is hidden in the first view. */
const isHidden = (cliff: Cliff): boolean =>
  cliff.items.some((c, i) => c !== "." && !isSeen(cliff, i, 0));

/** Whether its fewest moves can be followed: what `seen` calls not "never". */
function canFollow(cliff: Cliff): boolean {
  const moves = solution(dataOf(cliff))?.moves ?? "";
  const { states } = replayRoom(gameOf(cliff), moves);
  return [...new Set(states.map(({ at }) => at))].every((at) =>
    [0, 1, 2, 3].some((quarter) => isSeen(cliff, at, quarter)),
  );
}

/** Whether too much of the room, or a whole side of it, is in no play. */
function isLarge(cliff: Cliff, cells: ReadonlySet<number>): boolean {
  const { w, h } = cliff;
  const xs = new Set([...cells].map((i) => i % w));
  const ys = new Set([...cells].map((i) => Math.floor(i / w)));
  return xs.size < w || ys.size < h || w * h - cells.size > UNUSED * w * h;
}

/** Whether the room can be followed as it lies, and each gem costs moves. */
function isFair(cliff: Cliff): boolean {
  if (isHidden(cliff) || !canFollow(cliff)) return false;
  const moves = firstWays(cliff).get(cliff.flag)?.moves ?? 0;
  return cliff.gems.every((gem) => {
    const way = firstWays(withItem(cliff, gem, ".")).get(cliff.flag);
    return way !== undefined && way.moves < moves;
  });
}

/** The room turned so that it is fair, or null when no turn is. */
function fairTurn(from: Measured<Cliff> | null): Measured<Cliff> | null {
  if (!from) return null;
  for (const turn of TURNS) {
    const room = parseCliff(lying(dataOf(from.room), turn));
    if (room && isFair(room)) return { ...from, room };
  }
  return null;
}

/**
 * The room with fewer edges in its ground, where that takes nothing from the
 * effort: what the climb leaves behind is rough, and only some of it matters.
 */
function calmed(from: Measured<Cliff>, most: number): Cliff {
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
        const found = flagged(room, best.effort, most);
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
  from: Measured<Cliff>,
  target: number,
): Cliff {
  let [now, best] = [from, from];
  for (let tries = 0; tries < PATIENCE && best.effort < target; tries++) {
    let tried: Cliff | null = now.room;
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
  return calmed(best, target);
}

type Solved = { data: RoomData; cliff: Cliff; way: Way };

const bestLying = (cliff: Cliff) =>
  bestTurn<RoomData, Solved>(dataOf(cliff), {
    turned: lying,
    isLost: (data) => isHidden(parseCliff(data) ?? cliff),
    solve: (data) => {
      const room = parseCliff(data);
      const way = room && firstWays(room).get(room.flag);
      return way ? { data, cliff: room, way } : null;
    },
    seen,
  });

/** Whether the way is what the easy prompt says: the fan, then the flag. */
function endsFromFan({ data, cliff }: Solved): boolean {
  const moves = solution(data)?.moves ?? "";
  const { states } = replayRoom(gameOf(cliff), moves.slice(0, -1));
  return isFan(cliff, states.at(-1)?.at ?? -1);
}

/** Why the room is not one for `aim`, or undefined when it is. */
function refusal(
  aim: Ranked,
  solved: Solved & { isHome: boolean },
): string | undefined {
  const { data, way, isHome } = solved;
  const { moves, glides } = way;
  if (aim === "easy") {
    if (!isHome) return "hidden";
    if (moves < EASY_MOVES) return "too short";
    if (!direct(data) || glides > 1) return "not direct";
    return endsFromFan(solved) ? undefined : "not as its prompt says";
  }
  if (direct(data)) return "too short";
  if (aim === "medium") {
    if (moves < MEDIUM.moves[0] || glides < MEDIUM.glides[0])
      return "too short";
    return moves > MEDIUM.moves[1] || glides > MEDIUM.glides[1]
      ? "too long"
      : undefined;
  }
  return moves < HARD.moves || glides < HARD.glides ? "too short" : undefined;
}

const PROMPTS: Readonly<Record<Ranked, string>> = {
  easy: "Collect the gem, let the fan lift you and glide to the flag.",
  medium:
    "Glide off high edges and let the fans lift you. Collect every gem, then land on the flag.",
  hard: "The fans take turns: fly off one and the still ones start to blow, while the others stop. Collect every gem, then land on the flag.",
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
 * What stands in the room, in its least turn: the start, the flag, the fans
 * and the gems. With the same of these another ground mostly plays alike.
 */
const furnitureOf = (data: RoomData): string =>
  TURNS.map((turn) => lying(data, turn).items.join()).sort()[0] ?? "";

/** `given`: the grounds and the furniture of the rooms given out and known. */
const wind = (given: Set<string>): Generator => ({
  make(seed, aim) {
    const next = ownRandom(seed);
    const shapes = SHAPES[aim];
    const shape = shapes[between(next, [0, shapes.length - 1])] as Shape;
    const target = between(next, shape.target);
    let from: Measured<Cliff> | null = null;
    for (let n = 0; n < STARTS && !from; n++) {
      from = fairTurn(flagged(draw(next, shape), 0, target));
    }
    if (!from) return { no: "no start" };
    const room = harder(next, from, target);
    if (idle(dataOf(room))) return { no: "idle" };
    const play = playOf(room);
    if (!play) return { no: "too large" };
    if (aim === "easy" && play.lost > 0) return { no: "dead end" };
    if (isLarge(room, play.cells)) return { no: "unused ground" };
    const best = bestLying(room);
    if (!best) return { no: "hidden" };
    const no = refusal(aim, best);
    if (no) return { no };
    const { data, cliff, way } = best;
    const ground = groundOf(data);
    const furniture = furnitureOf(data);
    if (given.has(ground)) return { no: "known ground" };
    if (given.has(furniture)) return { no: "same furniture" };
    given.add(ground).add(furniture);
    return {
      data,
      effort: effortFrom(way, cliff),
      prompt: PROMPTS[aim],
      facts: {
        size: cliff.w,
        fans: fansOf(cliff).length,
        gems: cliff.gems.length,
        moves: way.moves,
        glides: way.glides,
        positions: play.positions,
        "lost positions": play.lost,
        "unused cells": cliff.ground.length - play.cells.size,
      },
    };
  },
  same(data) {
    // Ground that is in no play makes no other room.
    const cliff = parseCliff(data) as Cliff;
    const cells = playOf(cliff)?.cells;
    const ground = cliff.ground.map((z, i) => (cells?.has(i) ? z : "x"));
    const seenRoom = dataOf({ ...cliff, ground });
    const texts = TURNS.map((turn) => canonical(lying(seenRoom, turn)));
    return texts.sort((a, b) => (a < b ? -1 : 1))[0];
  },
  known(data) {
    const room = data as RoomData;
    given.add(groundOf(room)).add(furnitureOf(room));
  },
  effortOf,
});

export const maker = (): Generator => wind(new Set());
