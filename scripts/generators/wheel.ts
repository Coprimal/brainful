// Makes rooms of Turntable: a floor with turntables in it, their arms and the
// gems at random, and the flag on the cell that is the most work to get to. No
// cell counts that one comes to without a turn of each turntable, so the room is
// a puzzle from the start; small changes then make it harder.
import { canonical } from "../../src/core/canonical.ts";
import { CAMERA, HOME_ANGLE, STEP } from "../../src/core/iso.ts";
import type { Ranked } from "../../src/core/level.ts";
import {
  beside,
  DIRS,
  type Room,
  replayRoom,
  WELL,
} from "../../src/core/room.ts";
import {
  direct,
  idle,
  seen,
  solution,
  type WheelData,
} from "../../src/core/types/wheel.ts";
import {
  gameOf,
  type Hall,
  heightsOf,
  MAX_HIGH,
  MAX_MIDDLE,
  parseHall,
  type WheelPart,
  wheelAt,
} from "../../src/core/types/wheel-sim.ts";
import {
  mirrors,
  shuffler,
  TURNS,
  type Turn,
  turnCell,
} from "../../src/core/vary.ts";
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
  wheels: number;
  gems: number;
  /** Blocks of one height laid over the floor. */
  plateaus: Range;
  /** A room is made harder up to an effort drawn from these. */
  target: Range;
};

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  easy: { side: 4, wheels: 1, gems: 0, plateaus: [1, 9], target: [7, 14] },
  medium: { side: 5, wheels: 1, gems: 1, plateaus: [2, 6], target: [32, 42] },
  hard: { side: 6, wheels: 2, gems: 2, plateaus: [3, 8], target: [70, 95] },
};

/** What the size table asks of the fewest moves. */
const EASY_MOVES = 4;
const MEDIUM = { moves: [10, 17], rides: [2, 3] } as const;
const HARD = { moves: 20, rides: 5, visits: 3 } as const;

/** At most this share of the floor may be left out of every play. */
const UNUSED = 0.25;

/** So many starts are tried for one room. */
const STARTS = 100_000;
/** A room that has not become harder for so many changes is given up. */
const PATIENCE = 300;
/** How readily a change that makes it easier is taken, in points of effort. */
const WARMTH = 1;

type Way = { moves: number; turns: number; rides: number };

/** What the turns and rides of a way count for; the first ride is free. */
const workOf = ({ turns, rides }: Way) =>
  3 * turns + 5 * Math.max(0, rides - 1);

/**
 * For each cell the fewest moves that bring one there with every gem, the fewest
 * turns among them, and then the fewest rides: which of two equal ways is found
 * first hangs on how the room lies. `stuck`: the letter of a turntable that is
 * left alone.
 */
function firstWays(hall: Hall, stuck = ""): Map<number, Way> {
  const { ground, gems, start, wheels } = hall;
  // A place is a cell and how each turntable stands; a position is a place and
  // a bit for each gem taken. Where the moves lead hangs on the place alone.
  const places = ground.length * 4 ** wheels.length;
  const game = gameOf({ ...hall, gems: [] });
  const steps: { to: number; turns: number; rides: number }[][] = [];
  const stepsFrom = (place: number) => {
    const at = place % ground.length;
    const stands = Math.floor(place / ground.length);
    const turns = wheels.map((_, n) => (stands >> (2 * n)) & 3);
    steps[place] ??= game
      .moves({ at, turns, left: [] })
      .filter(({ letter }) => letter !== stuck)
      .map(({ state, isUse }) => ({
        to: state.turns.reduce(
          (sum, t, n) => sum + ground.length * ((t & 3) << (2 * n)),
          state.at,
        ),
        turns: isUse ? 1 : 0,
        rides: isUse && state.at !== at ? 1 : 0,
      }));
    return steps[place];
  };
  // Not the least work in principle: 2 turns with 2 rides cost 11, 3 turns with
  // one ride 9.
  const isLess = (a: Way, b: Way) =>
    a.moves === b.moves &&
    (a.turns < b.turns || (a.turns === b.turns && a.rides < b.rides));
  const all = (1 << gems.length) - 1;
  const ways: Way[] = [];
  ways[start] = { moves: 0, turns: 0, rides: 0 };
  const queue = [start];
  const first = new Map<number, Way>();
  for (const from of queue) {
    const way = ways[from] as Way;
    const place = from % places;
    const taken = (from - place) / places;
    const at = place % ground.length;
    const old = first.get(at);
    if (taken === all && (!old || isLess(way, old))) first.set(at, way);
    for (const { to, turns, rides } of stepsFrom(place)) {
      const gem = gems.indexOf(to % ground.length);
      const key = to + places * (gem < 0 ? taken : taken | (1 << gem));
      const next = {
        moves: way.moves + 1,
        turns: way.turns + turns,
        rides: way.rides + rides,
      };
      const known = ways[key];
      if (!known) queue.push(key);
      if (!known || isLess(next, known)) ways[key] = next;
    }
  }
  return first;
}

const effortFrom = (way: Way, { gems }: Hall): number =>
  way.moves + workOf(way) + 5 * gems.length;

/** How hard a room is, a whole number, from its fewest moves. */
function effortOf(data: unknown): number {
  const hall = parseHall(data);
  const way = hall && firstWays(hall).get(hall.flag);
  if (!way) throw new Error("effortOf: a room without a way");
  return effortFrom(way, hall);
}

/** Where the arms point, in the order of their text: north, east, south, west. */
const POINTS = [
  { x: 1, y: 0 },
  { x: 2, y: 1 },
  { x: 1, y: 2 },
  { x: 0, y: 1 },
] as const;

/** The steps to those sides. */
const SIDES = "URDL";

/** The side, of those above, that `side` comes to. */
function sideTo(side: number, turn: Turn): number {
  const { x, y } = turnCell(POINTS[side] ?? POINTS[0], 3, 3, turn);
  return POINTS.findIndex((p) => p.x === x && p.y === y);
}

/** A mirrored room is another one: its turntables still turn clockwise. */
function lying(data: WheelData, turn: Turn): WheelData {
  const [w, h] = [data.ground[0]?.length ?? 0, data.ground.length];
  const wheels = data.wheels.map((wheel) => {
    const arms = ["-", "-", "-", "-"];
    for (const side of POINTS.keys()) {
      arms[sideTo(side, turn)] = wheel.arms[side] ?? "-";
    }
    return { ...wheel, ...turnCell(wheel, w, h, turn), arms: arms.join("") };
  });
  return { ...turned(data, ["ground", "items"], turn), wheels };
}

const wheelsOf = ({ w, wheels }: Hall): WheelPart[] =>
  wheels.map(({ cell, middle, highs }) => ({
    x: cell % w,
    y: Math.floor(cell / w),
    middle,
    arms: highs.map((z) => (z === WELL ? "-" : z)).join(""),
  }));

const dataOf = (
  hall: Hall,
  ground: readonly (string | number)[] = hall.ground,
): WheelData => {
  const { w, h, items } = hall;
  const rows = (cells: readonly (string | number)[]) =>
    Array.from({ length: h }, (_, y) =>
      cells
        .slice(y * w, (y + 1) * w)
        .map((z) => (z === WELL ? "." : z))
        .join(""),
    );
  return { ground: rows(ground), items: rows(items), wheels: wheelsOf(hall) };
};

/** The room with other things on the same ground. */
const withItems = (hall: Hall, items: string[]): Hall => ({
  ...hall,
  items,
  start: items.indexOf("S"),
  flag: items.indexOf("F"),
  gems: items.flatMap((c, i) => (c === "G" ? [i] : [])),
});

const withItem = (hall: Hall, cell: number, item: string): Hall =>
  withItems(
    hall,
    hall.items.map((c, i) => (i === cell ? item : c)),
  );

/**
 * The room with its flag where the effort is greatest, from `least` to `most`,
 * or null when there is no such place.
 */
function flagged(
  hall: Hall,
  least: number,
  most: number,
): Measured<Hall> | null {
  const room = hall.flag < 0 ? hall : withItem(hall, hall.flag, ".");
  let ways = [...firstWays(room)].flatMap(([flag, way]) => {
    const effort = effortFrom(way, room);
    const isFree = room.items[flag] === "." && room.ground[flag] !== WELL;
    return isFree && effort >= least && effort <= most
      ? [{ flag, effort }]
      : [];
  });
  for (let n = 1; n <= room.wheels.length && ways.length > 0; n++) {
    const first = firstWays(room, String(n));
    ways = ways.filter(({ flag }) => !first.has(flag));
  }
  const [best] = ways.sort((a, b) => b.effort - a.effort);
  if (!best) return null;
  return { room: withItem(room, best.flag, "F"), effort: best.effort };
}

/** An arm is missing as often as it has any one of the heights. */
const armHigh = (next: () => number): number => {
  const z = between(next, [0, MAX_HIGH + 1]);
  return z > MAX_HIGH ? WELL : z;
};

/** Random ground with turntables, a start and its gems, no flag yet. */
function draw(next: () => number, shape: Shape): Hall | null {
  const { side, wheels: count, gems, plateaus } = shape;
  const ground = new Array<number>(side * side).fill(between(next, [0, 1]));
  for (let n = between(next, plateaus); n > 0; n--) {
    const [w, h] = [between(next, [1, 3]), between(next, [1, 3])];
    const z = between(next, [0, MAX_HIGH]);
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
  const wheels: Hall["wheels"] = [];
  while (wheels.length < count) {
    const [x, y] = [between(next, [1, side - 2]), between(next, [1, side - 2])];
    const cell = y * side + x;
    const under = [-1, 0, 1].flatMap((dy) =>
      [-1, 0, 1].map((dx) => cell + dy * side + dx),
    );
    if (under.some((i) => ground[i] === WELL)) {
      return null; // no room for the last one
    }
    for (const i of under) ground[i] = WELL;
    wheels.push({
      cell,
      middle: between(next, [0, MAX_MIDDLE]),
      arms: [cell - side, cell + 1, cell + side, cell - 1],
      highs: Array.from({ length: 4 }, () => armHigh(next)),
    });
  }
  const floor = shuffler(next)(
    ground.flatMap((z, i) => (z === WELL ? [] : [i])),
  );
  const items = ground.map((_, i) => {
    const n = floor.indexOf(i);
    return n === 0 ? "S" : n > 0 && n <= gems ? "G" : ".";
  });
  return withItems(
    { w: side, h: side, ground, items, start: 0, flag: -1, gems: [], wheels },
    items,
  );
}

/** The room with one thing changed, or null when that thing cannot be. */
function changed(next: () => number, hall: Hall): Hall | null {
  const { ground, items, wheels } = hall;
  const kind = next();
  if (kind < 0.35) {
    // An arm or a middle gets another height.
    const n = between(next, [0, wheels.length - 1]);
    const side = between(next, [0, 4]);
    return {
      ...hall,
      wheels: wheels.map((wheel, m) => {
        if (m !== n) return wheel;
        if (side === 4) {
          return { ...wheel, middle: between(next, [0, MAX_MIDDLE]) };
        }
        const high = armHigh(next);
        const highs = wheel.highs.map((z, k) => (k === side ? high : z));
        return { ...wheel, highs };
      }),
    };
  }
  const i = between(next, [0, ground.length - 1]);
  if (ground[i] === WELL) return null;
  if (kind < 0.6) {
    // The start or a gem goes to another cell.
    const signs = items.flatMap((c, k) => (".F".includes(c) ? [] : [k]));
    const from = signs[between(next, [0, signs.length - 1])] ?? 0;
    if (!".F".includes(items[i] ?? "")) return null;
    return withItems(
      hall,
      items.map((c, k) =>
        k === i ? (items[from] ?? ".") : k === from ? "." : c,
      ),
    );
  }
  // Mostly as high as a cell beside it, so that the ground stays calm.
  const other = ground[beside(hall, i, DIRS[between(next, [0, 3])] ?? "U")];
  const z =
    next() < 0.5 && other !== undefined && other !== WELL
      ? other
      : between(next, [0, MAX_HIGH]);
  if (z === ground[i]) return null;
  return { ...hall, ground: ground.map((old, k) => (k === i ? z : old)) };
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
      return high === WELL || high - floor <= over.z;
    }),
  );
  return 2 * open.length >= lines.length;
}

/**
 * Whether the cells and the turntables, as they stand, can all be seen from one
 * of these quarters of the view.
 */
function isOpen(
  hall: Hall,
  turns: readonly number[],
  cells: readonly number[],
  quarters: readonly number[],
): boolean {
  const room = { ...hall, ground: heightsOf(hall, turns) };
  const parts = hall.wheels.flatMap(({ cell, arms }) => [cell, ...arms]);
  return [
    ...cells,
    ...parts.filter((cell) => room.ground[cell] !== WELL),
  ].every((cell) => quarters.some((quarter) => isSeen(room, cell, quarter)));
}

/** Whether something that must be seen is hidden in the first view. */
const isHidden = (hall: Hall): boolean =>
  !isOpen(hall, [], [hall.start, hall.flag, ...hall.gems], [0]);

/** Whether its fewest moves can be followed from one of these quarters. */
function canFollow(hall: Hall, quarters: readonly number[]): boolean {
  const moves = solution(dataOf(hall))?.moves ?? "";
  // A walk between two turns is looked at once.
  const walks = new Map<readonly number[], number[]>();
  for (const { at, turns } of replayRoom(gameOf(hall), moves).states) {
    walks.set(turns, [...(walks.get(turns) ?? [hall.flag, ...hall.gems]), at]);
  }
  return [...walks].every(([turns, cells]) =>
    isOpen(hall, turns, cells, quarters),
  );
}

/**
 * How many positions there are, how many of them are lost, and what takes part:
 * the cells one comes to, and for each turntable its arms.
 */
function playOf(hall: Hall) {
  const game = gameOf(hall);
  const cells = new Set<number>();
  const arms = hall.wheels.map(() => new Set<number>());
  const counts = lostIn({
    ...game,
    key: (s) => {
      cells.add(s.at);
      for (const [n, wheel] of hall.wheels.entries()) {
        const side = wheel.arms.indexOf(s.at);
        if (side >= 0) arms[n]?.add((side - (s.turns[n] ?? 0) + 400) % 4);
      }
      return game.key(s);
    },
  });
  return counts && { ...counts, cells, arms };
}

/** Whether too much of the floor, or a whole side of the room, is in no play. */
function isLarge(hall: Hall, cells: ReadonlySet<number>): boolean {
  const { w, h, ground } = hall;
  const isIn = (i: number) => cells.has(i) || ground[i] === WELL;
  const used = [...ground.keys()].filter(isIn);
  const xs = new Set(used.map((i) => i % w));
  const ys = new Set(used.map((i) => Math.floor(i / w)));
  const unused = ground.length - used.length;
  return xs.size < w || ys.size < h || unused > UNUSED * w * h;
}

/**
 * Whether the room can be followed as it lies, an easy one in the first view and
 * without a dead end, and each gem costs moves.
 */
function isFair(hall: Hall, aim: Ranked): boolean {
  const quarters = aim === "easy" ? [0] : [0, 1, 2, 3];
  if (isHidden(hall) || !canFollow(hall, quarters)) return false;
  if (aim === "easy" && playOf(hall)?.lost !== 0) return false;
  const moves = firstWays(hall).get(hall.flag)?.moves ?? 0;
  return hall.gems.every((gem) => {
    const way = firstWays(withItem(hall, gem, ".")).get(hall.flag);
    return way !== undefined && way.moves < moves;
  });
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
      if (from.room.ground[i] === WELL) continue;
      const { ground } = best.room;
      const beside4 = DIRS.map((dir) => ground[beside(best.room, i, dir)]);
      const edges = (z?: number) =>
        beside4.filter((o) => o !== z && o !== WELL).length;
      for (const z of beside4) {
        if (z === undefined || z === WELL || edges(z) >= edges(ground[i]))
          continue;
        const room = {
          ...best.room,
          ground: ground.map((old, k) => (k === i ? z : old)),
        };
        const found = flagged(room, best.effort, most);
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

/** The room without the arms that nobody ever stands on. */
const trimmed = (hall: Hall, arms: readonly ReadonlySet<number>[]): Hall => ({
  ...hall,
  wheels: hall.wheels.map((wheel, n) => ({
    ...wheel,
    highs: wheel.highs.map((z, side) => (arms[n]?.has(side) ? z : WELL)),
  })),
});

type Solved = { data: WheelData; hall: Hall; way: Way };

/** The room as it can be seen best, out of those with the same effort. */
function bestLying(drawn: Hall) {
  const data = dataOf(drawn);
  const effort = effortOf(data);
  return bestTurn<WheelData, Solved>(data, {
    turned: lying,
    isLost: (lain) => isHidden(parseHall(lain) ?? drawn),
    solve: (lain) => {
      const hall = parseHall(lain);
      const way = hall && firstWays(hall).get(hall.flag);
      return way && effortFrom(way, hall) === effort
        ? { data: lain, hall, way }
        : null;
    },
    seen,
  });
}

/** How often the way comes onto a turntable and rides it. */
function visits({ data, hall }: Solved): number {
  const moves = solution(data)?.moves ?? "";
  const { states } = replayRoom(gameOf(hall), moves);
  let count = 0;
  let isNew = true;
  for (const [n, letter] of [...moves].entries()) {
    const [from, to] = [states[n]?.at ?? -1, states[n + 1]?.at ?? -1];
    const isTurn = letter === "1" || letter === "2";
    if (isTurn && from !== to && isNew) count++;
    if (isTurn && from !== to) isNew = false;
    else if (wheelAt(hall, from) !== wheelAt(hall, to)) isNew = true;
  }
  return count;
}

/** Why the room is not one for `aim`, or undefined when it is. */
function refusal(
  aim: Ranked,
  solved: Solved & { isHome: boolean },
): string | undefined {
  const { data, hall, way, isHome } = solved;
  const { moves, rides } = way;
  const isSplit = /\d\D+\d/.test(solution(data)?.moves ?? "");
  if (aim === "easy") {
    if (!isHome) return "hidden";
    if (moves < EASY_MOVES) return "too short";
    if (!direct(data)) return "not direct";
    return isSplit ? "turns at two points" : undefined;
  }
  if (direct(data)) return "too short";
  if (aim === "medium") {
    if (moves < MEDIUM.moves[0] || rides < MEDIUM.rides[0]) return "too short";
    if (moves > MEDIUM.moves[1] || rides > MEDIUM.rides[1]) return "too long";
    if (!isSplit) return "turns at one point";
    return new Set(hall.wheels[0]?.highs).size > 2 ? undefined : "too plain";
  }
  if (moves < HARD.moves || rides < HARD.rides) return "too short";
  // With two turntables it then comes back to one of them.
  return visits(solved) < HARD.visits ? "too plain" : undefined;
}

const PROMPTS: Readonly<Record<Ranked, string>> = {
  easy: "Turn the turntable to make a way. Reach the flag.",
  medium:
    "Turn the turntable to make a way. Take the gem, then reach the flag.",
  hard: "Turn the turntables to make a way. Take both gems, then reach the flag.",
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
const groundOf = (data: WheelData): string =>
  TURNS.map((turn) => lying(data, turn).ground.join()).sort()[0] ?? "";

/**
 * How the room is played: where the start, the flag, the gems and the
 * turntables are, and the way the board shows, in the least of the turns. Which
 * of two equal ways is shown hangs on how the room lies, so a text for each. As
 * long as nobody rides a mirror image is played alike, so it counts too.
 */
const playsOf = (data: WheelData): Set<string> =>
  new Set(
    TURNS.filter((turn) => !mirrors(turn)).map((shown) => {
      const from = lying(data, shown);
      const moves = [...(solution(from)?.moves ?? "")];
      const texts = TURNS.map((turn) => {
        const { items, wheels } = lying(from, turn);
        const middles = wheels.map(({ x, y }) => `(${x} ${y})`);
        const way = moves.map(
          (move) =>
            middles[Number(move) - 1] ??
            SIDES[sideTo(SIDES.indexOf(move), turn)],
        );
        return [...items, ...middles.sort(), way.join("")].join();
      });
      return texts.sort()[0] ?? "";
    }),
  );

/** `given`: the grounds and the plays of the rooms given out and known. */
const wheel = (given: Set<string>): Generator => ({
  make(seed, aim) {
    const next = ownRandom(seed);
    const shape = SHAPES[aim];
    const target = between(next, shape.target);
    let from: Measured<Hall> | null = null;
    for (let n = 0; n < STARTS && !from; n++) {
      const hall = draw(next, shape);
      const drawn = hall && flagged(hall, 0, target);
      if (drawn && isFair(drawn.room, aim)) from = drawn;
    }
    if (!from) return { no: "no start" };
    const made = harder(next, aim, from, target);
    const play = playOf(made);
    if (!play) return { no: "too large" };
    if (aim === "easy" && play.lost > 0) return { no: "dead end" };
    if (isLarge(made, play.cells)) return { no: "unused ground" };
    const room = trimmed(made, play.arms);
    if (idle(dataOf(room))) return { no: "idle" };
    const best = bestLying(room);
    if (!best) return { no: "hidden" };
    const no = refusal(aim, best);
    if (no) return { no };
    const { data, hall, way } = best;
    const ground = groundOf(data);
    const plays = playsOf(data);
    if (given.has(ground)) return { no: "known ground" };
    for (const play of plays) {
      if (given.has(play)) return { no: "twin by play" };
    }
    for (const text of [ground, ...plays]) given.add(text);
    return {
      data,
      effort: effortFrom(way, hall),
      prompt: PROMPTS[aim],
      facts: {
        size: hall.w,
        turntables: hall.wheels.length,
        gems: hall.gems.length,
        moves: way.moves,
        turns: way.turns,
        rides: way.rides,
        positions: play.positions,
        "lost positions": play.lost,
        "unused cells": hall.ground.filter(
          (z, i) => z !== WELL && !play.cells.has(i),
        ).length,
      },
    };
  },
  same(data) {
    // Ground that is in no play makes no other room, nor does an arm.
    const hall = parseHall(data) as Hall;
    const play = playOf(hall);
    const ground = hall.ground.map((z, i) =>
      z === WELL || play?.cells.has(i) ? z : "x",
    );
    const seenRoom = dataOf(play ? trimmed(hall, play.arms) : hall, ground);
    const texts = TURNS.filter((turn) => !mirrors(turn)).map((turn) => {
      const { wheels, ...rest } = lying(seenRoom, turn);
      return canonical({ ...rest, wheels: wheels.map(canonical).sort() });
    });
    return texts.sort((a, b) => (a < b ? -1 : 1))[0];
  },
  known(data) {
    const room = data as WheelData;
    for (const text of [groundOf(room), ...playsOf(room)]) given.add(text);
  },
  effortOf,
});

export const maker = (): Generator => wheel(new Set());
