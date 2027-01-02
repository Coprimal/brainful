// Makes levels of Past Self: random walls, plates and doors, and the flag on the
// cell that takes the most ticks. No cell counts that one self fewer gets to, so
// the level is a puzzle from the start; small changes then make it longer.
import { canonical } from "../../src/core/canonical.ts";
import type { Ranked } from "../../src/core/level.ts";
import { beside, DIRS } from "../../src/core/room.ts";
import { direct, type EchoData } from "../../src/core/types/echo.ts";
import {
  MAX_TICKS,
  type Place,
  parsePlace,
  replay,
  startOf,
  step,
} from "../../src/core/types/echo-sim.ts";
import { solve } from "../../src/core/types/echo-solve.ts";
import { relabel, shuffler, TURNS, type Turn } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";
import { between, type Measured, type Range, turned } from "./room-kit.ts";

type Shape = {
  side: number;
  selves: 2 | 3;
  /** How many doors each plate has: one number for each plate. */
  doors: readonly Range[];
  walls: Range;
  /** Ticks of the last self. */
  ticks: Range;
  /** How often helpers step off a plate. */
  changes: Range;
  /** At most this share of the last self's ticks are waits. */
  waits: number;
  /** At most this share of helpers that walk at random leave a way to win. */
  luck: number;
  prompt: string;
};

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  easy: {
    side: 4,
    selves: 2,
    doors: [[1, 1]],
    walls: [2, 6],
    ticks: [6, 10],
    changes: [0, 0],
    waits: 1 / 4,
    luck: 0.5,
    prompt:
      "Reach the flag. In round 1, stand on the plate; in round 2 a copy of you does the same and holds the door open for you.",
  },
  medium: {
    side: 5,
    selves: 2,
    doors: [
      [1, 2],
      [1, 2],
    ],
    walls: [5, 10],
    ticks: [12, 17],
    changes: [1, 3],
    waits: 1 / 4,
    luck: 0.05,
    prompt:
      "Reach the flag in round 2. Your copy can stand on only one plate at a time.",
  },
  hard: {
    side: 6,
    selves: 3,
    doors: [
      [1, 2],
      [1, 2],
      [1, 2],
    ],
    walls: [8, 15],
    ticks: [20, 28],
    changes: [2, 9],
    waits: 1 / 10,
    luck: 0.01,
    prompt:
      "Reach the flag in round 3. There are three plates, and two copies of you to help.",
  },
};

/** Changes tried on a level before it is given up. */
const STEPS = 3000;
/** How many ticks a change may cost: seldom many. */
const WARMTH = 0.5;
/** Plays with helpers that walk at random. */
const PLAYS = 1000;
/** Random maps drawn for a start before the try is given up. */
const STARTS = 10_000;
/**
 * At most this share of the cells are walls. Elsewhere a third of a board may be
 * dead, but here the walls are the maze: a hand-made level has 13 of 36.
 */
const WALLS = 0.4;
/** `reached` has a bit for each cell that is no wall. */
const MOST_FLOOR = 32;

/** Which plate has which letter is nothing to the player. */
const NAMES = ["abc", "acb", "bac", "bca", "cab", "cba"];

type Made = ReturnType<Generator["make"]>;
/** A level without its flag; `cells` as in the map. */
type Ground = Pick<Place, "w" | "h" | "cells" | "start">;

const isDoor = (c: string) => c >= "A" && c <= "C";
/** The cells of each plate and its doors, and where one can go, by cell. */
function partsOf({ w, h, cells }: Ground) {
  const near = cells.map((c, i) =>
    c === "#"
      ? []
      : DIRS.map((dir) => beside({ w, h }, i, dir)).filter(
          (to) => to >= 0 && cells[to] !== "#",
        ),
  );
  /** The doors that somebody on this cell holds open. */
  const holds = cells.map((c, i) => {
    if (isDoor(c)) return [i];
    const door = c.toUpperCase();
    return isDoor(door)
      ? cells.flatMap((other, k) => (other === door ? [k] : []))
      : [];
  });
  return { near, holds };
}

/**
 * For each cell the tick at which the last of `selves` can first be there, -1
 * for never; null with too much floor. Whoever can be somewhere can wait there,
 * so each position counts once; the positions that differ in the last self alone
 * are looked at together, with a bit for each of its cells.
 */
function reached(ground: Ground, selves: number): number[] | null {
  const { cells, start } = ground;
  const floor = cells.flatMap((c, i) => (c === "#" ? [] : [i]));
  const n = floor.length;
  if (n > MOST_FLOOR) return null;
  const parts = partsOf(ground);
  const bitsOf = (list: readonly number[] = []) =>
    list.reduce((bits, cell) => bits | (1 << floor.indexOf(cell)), 0);
  const near = floor.map((cell) => bitsOf(parts.near[cell]));
  const holds = floor.map((cell) => bitsOf(parts.holds[cell]));
  const noDoor = ~bitsOf(floor.filter((cell) => isDoor(cells[cell] ?? "")));
  /** Where a self can be after this tick, `open` being open to it. */
  const onward = (at: number, open: number): number =>
    (1 << at) | ((near[at] as number) & (open | (holds[at] as number)));
  const first: number[] = cells.map((_, i) => (i === start ? 0 : -1));
  // With one or two helpers their cells make one number, without one it is 0.
  const helpers = selves - 1;
  const seen = new Int32Array(n ** helpers);
  let fresh = new Int32Array(n ** helpers);
  let coming = new Int32Array(n ** helpers);
  const from = floor.indexOf(start);
  const begin = helpers === 2 ? from * n + from : helpers === 1 ? from : 0;
  seen[begin] = fresh[begin] = 1 << from;
  let active = [begin];
  for (let tick = 1; active.length > 0 && tick <= MAX_TICKS; tick++) {
    const next: number[] = [];
    let all = 0;
    for (const position of active) {
      const one = helpers === 2 ? Math.floor(position / n) : position;
      const two = position % n;
      const openToTwo = helpers > 0 ? noDoor | (holds[one] as number) : noDoor;
      const open = helpers > 1 ? openToTwo | (holds[two] as number) : openToTwo;
      let last = 0;
      for (let bits = fresh[position] as number; bits !== 0; bits &= bits - 1) {
        last |= onward(31 - Math.clz32(bits & -bits), open);
      }
      fresh[position] = 0;
      const ones = helpers > 0 ? onward(one, noDoor) : 1;
      const twos = helpers > 1 ? onward(two, openToTwo) : 1;
      for (let a = ones; a !== 0; a &= a - 1) {
        const i = 31 - Math.clz32(a & -a);
        for (let b = twos; b !== 0; b &= b - 1) {
          const k = 31 - Math.clz32(b & -b);
          const to = helpers > 1 ? i * n + k : i;
          const more = last & ~(seen[to] as number);
          if (more === 0) continue;
          seen[to] = (seen[to] as number) | more;
          if (coming[to] === 0) next.push(to);
          coming[to] = (coming[to] as number) | more;
          all |= more;
        }
      }
    }
    for (; all !== 0; all &= all - 1) {
      const cell = floor[31 - Math.clz32(all & -all)] as number;
      if (first[cell] === -1) first[cell] = tick;
    }
    active = next;
    [fresh, coming] = [coming, fresh];
  }
  return first;
}

/** The fewest ticks, and how often a helper then steps off a plate at least. */
type Way = { ticks: number; changes: number };

function wayOf(place: Place): Way | null {
  const { cells, start, flag, selves } = place;
  const { near, holds } = partsOf(place);
  const size = cells.length;
  const isPlate = cells.map((c) => c >= "a" && c <= "c");
  const costs = new Map([[(start * (size ** selves - 1)) / (size - 1), 0]]);
  const done = new Set(costs.keys());
  let ring = costs;
  for (let ticks = 0; ring.size > 0 && ticks <= MAX_TICKS; ticks++) {
    const won = [...ring].filter(([key]) => key % size === flag);
    if (won.length > 0) {
      return { ticks, changes: Math.min(...won.map(([, cost]) => cost)) };
    }
    const next = new Map<number, number>();
    for (const [key, cost] of ring) {
      const at = Array.from(
        { length: selves },
        (_, i) => Math.floor(key / size ** (selves - 1 - i)) % size,
      );
      const open = new Set<number>();
      let ways: [key: number, cost: number][] = [[0, cost]];
      for (const [i, cell] of at.entries()) {
        for (const door of holds[cell] ?? []) open.add(door);
        const tos = (near[cell] ?? []).filter(
          (to) => !isDoor(cells[to] ?? "") || open.has(to),
        );
        const off = isPlate[cell] && i < selves - 1 ? 1 : 0;
        ways = ways.flatMap(([k, c]) => [
          [k * size + cell, c] as [number, number],
          ...tos.map((to): [number, number] => [k * size + to, c + off]),
        ]);
      }
      for (const [k, c] of ways) {
        if (done.has(k) || c >= (next.get(k) ?? Number.POSITIVE_INFINITY)) {
          continue;
        }
        next.set(k, c);
      }
    }
    for (const key of next.keys()) done.add(key);
    ring = next;
  }
  return null;
}

const effortFrom = ({ ticks, changes }: Way, selves: number): number =>
  ticks + 10 * (selves - 2) + 5 * changes;

function effortOf(data: unknown): number {
  const place = parsePlace(data);
  const way = place && wayOf(place);
  if (!way) throw new Error("effortOf: a level without a known way");
  return effortFrom(way, place.selves);
}

const lying = (data: EchoData, turn: Turn): EchoData =>
  turned(data, ["rows"], turn);

const dataOf = ({
  w,
  cells,
  flag,
  selves,
}: Omit<Place, "start">): EchoData => ({
  rows: Array.from({ length: cells.length / w }, (_, y) =>
    cells
      .map((c, i) => (i === flag ? "F" : c))
      .slice(y * w, (y + 1) * w)
      .join(""),
  ),
  selves: selves as 2 | 3,
});

/**
 * The level with its flag on the best cell that one self fewer does not get to,
 * null without one. Best is the most ticks, no more than `most`; of these only
 * `waits` may be more than the way would take with all doors open, so that the
 * last self hardly ever waits.
 */
function flagged(
  ground: Ground,
  selves: number,
  least: number,
  most: number,
  waits: number,
): Measured<Place> | null {
  const all = reached(ground, selves);
  if (!all || Math.max(...all) < least) return null;
  const fewer = reached(ground, selves - 1);
  const cells = ground.cells.map((c) => (isDoor(c) ? "." : c));
  const open = reached({ ...ground, cells }, 1) ?? [];
  let [flag, effort] = [-1, least - 1];
  for (const [cell, ticks] of all.entries()) {
    if (ground.cells[cell] !== "." || (fewer?.[cell] ?? 0) >= 0) continue;
    if (ticks > most) continue;
    const worth = Math.min(ticks, (open[cell] as number) + waits);
    if (worth > effort) [flag, effort] = [cell, worth];
  }
  return flag < 0 ? null : { room: { ...ground, flag, selves }, effort };
}

/** A random map without a flag. */
function draw(next: () => number, { side, doors, walls }: Shape): Ground {
  const things = [
    "S",
    ...doors.flatMap((range, i) => [
      "abc"[i] as string,
      ...Array<string>(between(next, range)).fill("ABC"[i] as string),
    ]),
    ...Array<string>(between(next, walls)).fill("#"),
  ];
  const floor = Array<string>(side * side - things.length).fill(".");
  const cells = shuffler(next)([...things, ...floor]);
  return { w: side, h: side, cells, start: cells.indexOf("S") };
}

/** The map with one thing changed, or null when that thing cannot be. */
function changed(next: () => number, { w, h, cells }: Ground): Ground | null {
  const [i, k] = [0, 0].map(() => between(next, [0, cells.length - 1]));
  const [one, two] = [cells[i as number], cells[k as number]];
  const out = [...cells];
  if (next() < 0.5) {
    if (one !== "." && one !== "#") return null;
    out[i as number] = one === "." ? "#" : ".";
  } else {
    if (one === two) return null;
    out[i as number] = two as string;
    out[k as number] = one as string;
  }
  return { w, h, cells: out, start: out.indexOf("S") };
}

/** The level with walls where nobody ever comes. */
function trimmed(place: Place): Place {
  const all = reached(place, place.selves);
  const cells = place.cells.map((c, i) => ((all?.[i] ?? 0) < 0 ? "#" : c));
  return { ...place, cells };
}

const ticksTo = (place: Place, cells: string[], selves = place.selves) =>
  reached({ ...place, cells }, selves)?.[place.flag] ?? -1;

/** The level with walls for doors that nobody needs, as far as each plate keeps one. */
function withoutSpares(place: Place): Place {
  const ticks = ticksTo(place, place.cells);
  let { cells } = place;
  for (const [i, c] of place.cells.entries()) {
    if (!isDoor(c) || cells.indexOf(c) === cells.lastIndexOf(c)) continue;
    const shut = cells.map((other, k) => (k === i ? "#" : other));
    if (ticksTo(place, shut) === ticks) cells = shut;
  }
  return trimmed({ ...place, cells });
}

/** Whether some door is no way for anyone, or a plate holds open what need not be. */
function hasSpareDoor(place: Place): boolean {
  const { cells, selves } = place;
  const ticks = ticksTo(place, cells);
  const doors = cells.flatMap((c, i) => (isDoor(c) ? [i] : []));
  const isSpare = doors.some((door) => {
    const shut = cells.map((c, i) => (i === door ? "#" : c));
    return ticksTo(place, shut) === ticks;
  });
  const letters = new Set(doors.map((door) => cells[door]));
  return (
    isSpare ||
    [...letters].some((letter) => {
      const open = cells.map((c) => (c === letter ? "." : c));
      return (
        ticksTo(place, open) === ticks && ticksTo(place, open, selves - 1) < 0
      );
    })
  );
}

function turnMove(move: string, turn: Turn): string {
  let to = move;
  if (turn & 1) to = { U: "L", L: "U", D: "R", R: "D" }[to] ?? to;
  if (turn & 2) to = { L: "R", R: "L" }[to] ?? to;
  if (turn & 4) to = { U: "D", D: "U" }[to] ?? to;
  return to;
}

/** The least text of a map and a way in it, over the 8 turns and NAMES. */
function leastText(data: EchoData, moves = ""): string {
  const texts = TURNS.flatMap((turn) => {
    const { rows } = lying(data, turn);
    const way = [...moves].map((move) => turnMove(move, turn)).join("");
    return NAMES.map(
      (names) =>
        rows
          .map(relabel([..."abcABC"], [...names, ...names.toUpperCase()]))
          .join("/") + way,
    );
  });
  return texts.sort()[0] ?? "";
}

/**
 * What one sees of a level's play: the start, the flag, the plates, the doors and
 * the shown way. With other walls it is no new puzzle. Which of the shortest ways
 * is shown hangs on how the level lies, so there is one text for each way that
 * some turn of it shows.
 */
const playsOf = (data: EchoData): Set<string> =>
  new Set(
    TURNS.map((shown) => {
      const from = lying(data, shown);
      const place = parsePlace(from);
      const rows = from.rows.map((row) => row.replaceAll("#", "."));
      return leastText({ ...from, rows }, (place && solve(place)) ?? "");
    }),
  );

/** Whether a line along the edge is all wall. */
const hasWallLine = ({ rows }: EchoData): boolean =>
  TURNS.some((turn) =>
    /^#*$/.test(lying({ rows, selves: 2 }, turn).rows[0] ?? ""),
  );

/** How often the last self waits. */
const waitsIn = (moves: string): number =>
  moves.slice(moves.lastIndexOf("B") + 1).split("W").length - 1;

/** Whether the last self gets there too when it stands still for its first tick. */
function canBeLate(place: Place, moves: string): boolean {
  const helpers = moves.slice(0, moves.lastIndexOf("B") + 1);
  return solve(place, replay(place, `${helpers}W`).play) !== null;
}

const isIn = (n: number, [least, most]: Range) => n >= least && n <= most;

/** Whether more than `luck` of helpers that walk at random leave a way to win. */
function isLucky(
  next: () => number,
  place: Place,
  ticks: number,
  luck: number,
): boolean {
  let ways = 0;
  for (let n = 0; n < PLAYS && ways <= luck * PLAYS; n++) {
    let play = startOf(place);
    while (play.past.length < place.selves - 1) {
      for (let t = 0; t < ticks; t++) {
        const can = [..."UDLRW"].flatMap((letter) => {
          const r = step(place, play, letter);
          return "play" in r ? [r.play] : [];
        });
        play = can[between(next, [0, can.length - 1])] ?? play;
      }
      play = { past: [...play.past, play.walk], walk: [place.start] };
    }
    if (solve(place, play) !== null) ways++;
  }
  return ways > luck * PLAYS;
}

/**
 * The board of a level that is long enough, or why it is none; `played` as
 * `playsOf` says them.
 */
function finished(
  next: () => number,
  place: Place,
  aim: Ranked,
  played: Set<string>,
): Made {
  const shape = SHAPES[aim];
  const { selves, prompt } = shape;
  const data = dataOf(place);
  if (hasWallLine(data)) return { no: "wall along an edge" };
  const walls = place.cells.filter((c) => c === "#").length;
  if (walls > WALLS * place.cells.length) return { no: "too many walls" };
  if (!parsePlace(data) || hasSpareDoor(place)) return { no: "spare door" };
  const moves = solve(place) ?? "";
  const waits = waitsIn(moves);
  const way = wayOf(place);
  if (!way) return { no: "no way" };
  if (waits > shape.waits * way.ticks) return { no: "too many waits" };
  const isLate = canBeLate(place, moves);
  if (aim !== "hard" && !isLate) return { no: "no tick to lose" };
  if (!isIn(way.changes, shape.changes))
    return { no: "plates left too seldom or too often" };
  if (direct(data) !== (aim === "easy")) return { no: "not direct" };
  const plays = playsOf(data);
  for (const play of plays) {
    if (played.has(play)) return { no: "twin by play" };
  }
  if (isLucky(next, place, way.ticks, shape.luck)) return { no: "luck" };
  const ticks = moves.length - moves.lastIndexOf("B") - 1;
  if (ticks !== way.ticks || ticksTo(place, place.cells) !== ticks) {
    throw new Error("echo: reached, wayOf and solve do not agree");
  }
  for (const play of plays) played.add(play);
  return {
    data,
    effort: effortFrom(way, selves),
    prompt,
    facts: {
      size: place.w,
      selves,
      plates: shape.doors.length,
      doors: place.cells.filter(isDoor).length,
      ticks: way.ticks,
      waits,
      walls,
      "plates that helpers step off": way.changes,
      "a tick can be lost": isLate ? 1 : 0,
    },
  };
}

/** `played`: the levels given out and known so far, as `playsOf` says them. */
const echo = (played: Set<string>): Generator => ({
  make(next, aim) {
    const shape = SHAPES[aim];
    const target = between(next, shape.ticks);
    let best: Measured<Place> | null = null;
    const waits = Math.floor(shape.waits * target);
    for (let n = 0; n < STARTS && !best; n++) {
      best = flagged(draw(next, shape), shape.selves, 1, target, waits);
    }
    if (!best) return { no: "no draw" };
    let made: Made = { no: "too short" };
    for (let n = 0; n < STEPS && "no" in made; n++) {
      let tried: Ground | null = best.room;
      for (let k = between(next, [1, 3]); k > 0 && tried; k--) {
        tried = changed(next, tried);
      }
      const least = Math.max(
        1,
        Math.ceil(best.effort + WARMTH * Math.log(next())),
      );
      const found: Measured<Place> | null =
        tried && flagged(tried, shape.selves, least, target, waits);
      if (!found) continue;
      best = found;
      if (best.effort === target) {
        made = finished(next, withoutSpares(best.room), aim, played);
      }
    }
    return made;
  },
  known(data) {
    for (const play of playsOf(data as EchoData)) played.add(play);
  },
  same(data) {
    const place = parsePlace(data);
    if (!place) return canonical(data);
    return `${place.selves} ${leastText(dataOf(trimmed(place)))}`;
  },
  effortOf,
});

export const maker = (): Generator => echo(new Set());
