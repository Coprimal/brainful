// Makes levels of Bounce: random ground, springs put one after the other where
// the ball lands, then the basket and the gems on the way it takes. All ways to
// set up the springs are tried: they say how hard the level is, and whether each
// spring and each gem is needed.
import { canonical } from "../../src/core/canonical.ts";
import type { Ranked } from "../../src/core/level.ts";
import { beside, DIRS } from "../../src/core/room.ts";
import { type BounceData, direct, seen } from "../../src/core/types/bounce.ts";
import {
  type Hop,
  JUMP,
  parseYard,
  placesOn,
  type Run,
  run,
  type Springs,
  type Yard,
} from "../../src/core/types/bounce-sim.ts";
import { BUDGET, winsWith } from "../../src/core/types/bounce-solve.ts";
import { shuffler, TURNS, type Turn } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";
import { bestTurn, between, isLost, type Range, turned } from "./room-kit.ts";

type Shape = {
  /** Columns and rows. */
  sizes: readonly (readonly [w: number, h: number])[];
  /** A cell has one of these heights. */
  heights: readonly number[];
  springs: Range;
  gems: Range;
  /** Landings of the ball on its way into the basket. */
  hops: Range;
  /** Ways to set up the springs for each one that wins. */
  tries: Range;
  /** The most ways to win. */
  wins: number;
  /** At most this share of the cells the ball neither lands on nor bumps into. */
  dead: number;
};

const UNEVEN: readonly number[] = [0, 0, 0, 0, 0, 1, 1, 2, 2, 3];

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  easy: {
    // On 4 x 4 alone only six levels are played differently.
    sizes: [
      [4, 4],
      [4, 5],
      [5, 5],
    ],
    // Mostly low, or the first view hides a cell.
    heights: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 3],
    springs: [1, 1],
    gems: [0, 0],
    hops: [3, 6],
    tries: [1, 100],
    wins: 100,
    dead: 1 / 3,
  },
  medium: {
    sizes: [[5, 5]],
    heights: UNEVEN,
    springs: [2, 2],
    gems: [1, 1],
    hops: [6, 12],
    tries: [20, 90],
    wins: 2,
    dead: 1 / 6,
  },
  hard: {
    sizes: [[6, 6]],
    heights: UNEVEN,
    springs: [3, 4],
    gems: [2, 3],
    hops: [8, 30],
    tries: [400, 20_000],
    wins: 1,
    dead: 1 / 9,
  },
};

const PROMPTS = [
  "Set up the spring, then let the ball go. It must bounce into the basket.",
  "Set up the springs, then let the ball go. It must touch the gem and bounce into the basket.",
  "Set up the springs, then let the ball go. It must touch every gem and bounce into the basket.",
] as const;
const promptOf = (gems: number) => PROMPTS[Math.min(gems, 2)];

/** What comes of all ways to set up the springs. */
type Study = {
  /** Ways with all springs on the way of the ball, and those that win. */
  tried: number;
  wins: number;
  /** The shortest way that wins; of the same length, the first found. */
  way: readonly Hop[];
  /** Its springs, and after them those of all ways as short. */
  best: readonly Springs[];
  /** The cells the ball ever lands on, and those it ever bumps into. */
  landed: ReadonlySet<number>;
  bumped: ReadonlySet<number>;
};

/** Which landings a flight has had: the number of the flight, by cell, way, peak. */
const met = new Float64Array(36 * 4 * 8);
let flights = 0;

/** What `run` says, only faster: this is most of the work. */
function fly(yard: Yard, springs: Springs): Run {
  const { ground, start, flag, gems } = yard;
  const floor = (cell: number) => ground[cell] as number;
  const hops: Hop[] = [];
  flights++;
  let at = start;
  let dir = yard.throw;
  let peak = floor(start) + JUMP;
  for (;;) {
    const key = (at * 4 + DIRS.indexOf(dir)) * 8 + peak;
    if (met[key] === flights) return { hops, end: "loop" };
    met[key] = flights;
    const to = beside(yard, at, dir);
    if (to < 0) {
      hops.push({ from: at, to, dir, peak, rise: 0 });
      return { hops, end: "off" };
    }
    if (floor(to) > peak) {
      hops.push({ from: at, to: at, dir, peak, rise: 0 });
      return { hops, end: "wall" };
    }
    const spring = to === start ? yard.throw : springs.get(to);
    const high = spring ? floor(to) + JUMP : Math.max(peak - 1, floor(to));
    const rise = to === flag ? 0 : high - floor(to);
    hops.push({ from: at, to, dir, peak, rise });
    if (to === flag) {
      const isIn = gems.every((gem) => hops.some((hop) => hop.to === gem));
      return { hops, end: isIn ? "in" : "short" };
    }
    if (rise === 0) return { hops, end: "stop" };
    at = to;
    peak = high;
    dir = spring ?? dir;
  }
}

/**
 * Goes through all ways to set up `count` springs, each on the way that the ball
 * takes with those before it, in the order of `winsWith`. `look` gets every way,
 * also those of fewer springs, and the cells where one more could stand; it
 * ends the search with false. Says whether the search came to its end.
 */
function eachWay(
  yard: Yard,
  count: number,
  look: (flight: Run, springs: Springs, free: readonly number[]) => boolean,
): boolean {
  const springs = new Map<number, BounceData["throw"]>();
  let runs = 0;
  const go = (past: readonly number[]): boolean => {
    if (++runs > BUDGET) return false;
    const flight = fly(yard, springs);
    const isLast = springs.size === yard.springs;
    const free = isLast
      ? []
      : placesOn(yard, flight).filter(
          (cell) => !springs.has(cell) && !past.includes(cell),
        );
    if (!look(flight, springs, free)) return false;
    if (springs.size === count) return true;
    for (const [n, cell] of free.entries()) {
      const done = [...past, ...free.slice(0, n)];
      for (const dir of DIRS) {
        springs.set(cell, dir);
        const isDone = go(done);
        springs.delete(cell);
        if (!isDone) return false;
      }
    }
    return true;
  };
  return go([]);
}

/** Null when there are too many ways, or more than `most` that win. */
function studyOf(yard: Yard, most = Number.POSITIVE_INFINITY): Study | null {
  const landed = new Set([yard.start]);
  const bumped = new Set<number>();
  let [tried, wins] = [0, 0];
  let way: readonly Hop[] = [];
  let best: Springs[] = [];
  const isAll = eachWay(yard, yard.springs, ({ hops, end }, springs) => {
    for (const { from, to, dir } of hops) {
      if (to >= 0 && to !== from) landed.add(to);
      if (to === from) bumped.add(beside(yard, from, dir));
    }
    if (springs.size < yard.springs) return true;
    tried++;
    if (end !== "in") return true;
    wins++;
    if (way.length === 0 || hops.length < way.length) {
      way = hops;
      best = [];
    }
    if (hops.length === way.length) best.push(new Map(springs));
    return wins <= most;
  });
  return isAll ? { tried, wins, way, best, landed, bumped } : null;
}

/**
 * How many ways there are to set up all springs, without trying them; null when
 * fewer springs are enough, or there are too many ways to tell.
 */
function waysOf(yard: Yard): number | null {
  let ways = 0;
  const isAll = eachWay(yard, yard.springs - 1, ({ end }, { size }, free) => {
    if (size === yard.springs - 1) ways += DIRS.length * free.length;
    return end !== "in";
  });
  return isAll ? ways : null;
}

const effortFrom = (yard: Yard, { tried, wins, way }: Study): number =>
  100 * yard.springs +
  20 * way.length +
  50 * yard.gems.length +
  Math.round(100 * Math.log10(tried / wins));

function effortOf(data: unknown): number {
  const yard = parseYard(data);
  const study = yard && studyOf(yard);
  if (!study || study.wins === 0) {
    throw new Error("effortOf: a level without a known way");
  }
  return effortFrom(yard, study);
}

function turnDir(dir: BounceData["throw"], turn: Turn): BounceData["throw"] {
  let to = dir;
  if (turn & 1) to = ({ U: "L", L: "U", D: "R", R: "D" } as const)[to];
  if (turn & 2) to = ({ U: "U", L: "R", D: "D", R: "L" } as const)[to];
  if (turn & 4) to = ({ U: "D", L: "L", D: "U", R: "R" } as const)[to];
  return to;
}

const lying = (data: BounceData, turn: Turn): BounceData => ({
  ...turned(data, ["ground", "items"], turn),
  throw: turnDir(data.throw, turn),
});

const rowsOf = (w: number, cells: readonly (string | number)[]): string[] =>
  Array.from({ length: cells.length / w }, (_, y) =>
    cells.slice(y * w, (y + 1) * w).join(""),
  );

/**
 * What one sees of a level's play, for each of its shortest ways: the start and
 * its throw, the basket, the gems and the springs that win, the least text over
 * the 8 turns. On other ground it is no new puzzle.
 */
const playsOf = (yard: Yard, { best }: Study): string[] =>
  best.map((springs) => {
    const texts = TURNS.map((turn) => {
      const dirs = yard.ground.map((_, i) => {
        const dir = springs.get(i);
        return dir ? turnDir(dir, turn) : ".";
      });
      const maps = {
        items: rowsOf(yard.w, yard.items),
        dirs: rowsOf(yard.w, dirs),
      };
      return canonical({
        ...turned(maps, ["items", "dirs"], turn),
        throw: turnDir(yard.throw, turn),
      });
    });
    return texts.sort()[0] ?? "";
  });

/** A level whose ball gets into the basket, or null. */
function draw(next: () => number, shape: Shape, isEasy: boolean) {
  const [w, h] = shape.sizes[between(next, [0, shape.sizes.length - 1])] ?? [
    0, 0,
  ];
  const ground = Array.from(
    { length: w * h },
    () => shape.heights[between(next, [0, shape.heights.length - 1])] ?? 0,
  );
  const start = between(next, [0, w * h - 1]);
  const yard: Yard = {
    w,
    h,
    ground,
    items: [],
    start,
    flag: -1,
    throw: DIRS[between(next, [0, 3])] ?? "U",
    springs: between(next, shape.springs),
    gems: [],
  };
  if (beside(yard, start, yard.throw) < 0) return null;
  const springs = new Map<number, BounceData["throw"]>();
  let last = -1;
  while (springs.size < yard.springs) {
    const r = fly(yard, springs);
    // An easy level has its spring where the ball comes to rest.
    if (isEasy && r.end !== "stop" && r.end !== "wall") return null;
    const free = placesOn(yard, r).filter((cell) => !springs.has(cell));
    const spot = isEasy
      ? r.hops.at(-1)?.to
      : free[between(next, [0, free.length - 1])];
    if (spot === undefined || !free.includes(spot)) return null;
    last = spot;
    springs.set(last, DIRS[between(next, [0, 3])] ?? "U");
  }
  const way = fly(yard, springs).hops.map(({ to }) => to);
  const first = way.indexOf(last);
  const isPlain = (cell: number) => cell >= 0 && cell !== start;
  const flags = [...new Set(way)].filter((cell) => {
    const at = way.indexOf(cell);
    return (
      isPlain(cell) &&
      !springs.has(cell) &&
      at > first &&
      at + 1 >= shape.hops[0] &&
      at + 1 <= shape.hops[1]
    );
  });
  const flag = flags[between(next, [0, flags.length - 1])];
  if (first < 0 || flag === undefined) return null;
  const spots = [...new Set(way.slice(0, way.indexOf(flag)))].filter(isPlain);
  const gems = shuffler(next)(spots).slice(0, between(next, shape.gems));
  if (gems.length < shape.gems[0]) return null;
  const items = ground.map((_, i) =>
    i === start ? "S" : i === flag ? "F" : gems.includes(i) ? "G" : ".",
  );
  return { ...yard, items, flag, gems };
}

const dataOf = (yard: Yard): BounceData => ({
  ground: rowsOf(yard.w, yard.ground),
  items: rowsOf(yard.w, yard.items),
  throw: yard.throw,
  springs: yard.springs,
});

/** Whether there are no more ways to win without some gem. */
const hasSpareGem = (yard: Yard, { wins }: Study): boolean =>
  yard.gems.some((gem) => {
    const gems = yard.gems.filter((g) => g !== gem);
    const study = studyOf({ ...yard, gems });
    return !study || study.wins === wins;
  });

/** Whether some line along the edge is nothing to the ball. */
function hasDeadLine({ w, h }: Yard, { landed, bumped }: Study): boolean {
  const cells = [...landed, ...bumped];
  return [
    cells.some((i) => i < w),
    cells.some((i) => i >= w * (h - 1)),
    cells.some((i) => i % w === 0),
    cells.some((i) => i % w === w - 1),
  ].includes(false);
}

/**
 * Whether the shown way also wins when all ground is as low, with a spring where
 * the ball then comes to rest without one.
 */
function isFlat(yard: Yard, { best: [springs] }: Study): boolean {
  if (!springs) return false;
  const flat = { ...yard, ground: yard.ground.map(() => 0) };
  const rest = run(flat, new Map()).hops.at(-1)?.to ?? -1;
  return springs.has(rest) && run(flat, springs).end === "in";
}

/** Whether the ball gets somewhere that no throw from the lowest floor does. */
function isHigh({ ground, start }: Yard, { way, best }: Study): boolean {
  let peak = 0; // as if every spring stood on the lowest floor
  return way.some(({ from, to }) => {
    peak = from === start || best[0]?.has(from) ? JUMP : peak - 1;
    return to !== from && (peak < 1 || (ground[to] ?? 0) > peak);
  });
}

const isHidden = (data: BounceData): boolean => {
  const yard = parseYard(data);
  return (
    !yard ||
    isLost(yard, {
      ground: yard.ground,
      boxes: [],
      pieces: [yard.start, yard.flag, ...yard.gems],
    })
  );
};

const isIn = (n: number, [least, most]: Range) => n >= least && n <= most;

/** Levels drawn for one try: few hard ones need all their springs. */
const DRAWS = 20;

/** Random levels looked at for one whose ball gets into the basket. */
const STARTS = 10_000;

/** How often an easy level may be one that `isFlat`. */
const FLAT = 0.3;

/** One level, or why it is none for `aim`; `played` as `playsOf` says them. */
function drawn(
  next: () => number,
  aim: Ranked,
  mayBeFlat: boolean,
  played: Set<string>,
): ReturnType<Generator["make"]> {
  const shape = SHAPES[aim];
  const isEasy = aim === "easy";
  let yard: Yard | null = null;
  for (let n = 0; n < STARTS && !yard; n++) yard = draw(next, shape, isEasy);
  if (!yard) return { no: "no draw" };
  // These two end nearly all hard draws, each as soon as it can.
  const ways = waysOf(yard);
  if (ways === null) return { no: "idle" };
  if (ways < shape.tries[0]) return { no: "off the size table" };
  const study = studyOf(yard, shape.wins);
  if (!study) return { no: "many ways" };
  const { tried, wins, way, landed, bumped } = study;
  const hops = way.length;
  const dead = yard.ground.filter((_, i) => !landed.has(i) && !bumped.has(i));
  if (!isIn(hops, shape.hops) || !isIn(tried / wins, shape.tries)) {
    return { no: "off the size table" };
  }
  if (isEasy && !direct(dataOf(yard))) return { no: "not direct" };
  if (
    hasDeadLine(yard, study) ||
    dead.length > shape.dead * yard.ground.length
  ) {
    return { no: "dead cells" };
  }
  if (isEasy && !mayBeFlat && isFlat(yard, study)) return { no: "flat" };
  if (aim === "hard" && !isHigh(yard, study)) return { no: "never high up" };
  if (hasSpareGem(yard, study)) return { no: "spare gem" };
  const plays = playsOf(yard, study);
  if (plays.some((play) => played.has(play))) return { no: "twin by play" };
  const best = bestTurn(dataOf(yard), {
    turned: lying,
    isLost: isHidden,
    solve: (data) => ({ data }),
    seen,
  });
  if (!best || (isEasy && !best.isHome)) return { no: "hidden" };
  const real = winsWith(yard, yard.springs);
  if (real?.tried !== tried || real.wins.length !== wins) {
    throw new Error("bounce: studyOf and winsWith do not agree");
  }
  for (const play of plays) played.add(play);
  return {
    data: best.data,
    effort: effortFrom(yard, study),
    prompt: promptOf(yard.gems.length),
    facts: {
      size: Math.max(yard.w, yard.h),
      springs: yard.springs,
      gems: yard.gems.length,
      bounces: hops,
      "ways to win": wins,
      "tries for a win": Math.round(tried / wins),
      "dead cells": dead.length,
    },
  };
}

/**
 * All easy levels that come out of this and are played differently: 20,000 tries
 * of four seeds gave so many, the last 10,000 no new one. To be counted again
 * when the easy recipe changes.
 */
const EASY_POOL = 34;

/** `played`: the levels given out and known so far, as `playsOf` says them. */
const bounce = (played: Set<string>): Generator => ({
  // Of rooms as small as the easy ones there are not enough for the usual 60.
  bands: { easy: 20, medium: 170, hard: 110 },
  make(next, aim) {
    // Else the spring of nearly every easy level stands where the ball would rest
    // on flat ground too. A level where the ground moves that place is not limited.
    const mayBeFlat = next() < FLAT;
    let made = drawn(next, aim, mayBeFlat, played);
    for (let n = 1; n < DRAWS && "no" in made; n++) {
      made = drawn(next, aim, mayBeFlat, played);
    }
    return made;
  },
  known(data) {
    const yard = parseYard(data);
    const study = yard && studyOf(yard);
    if (!yard || !study) return;
    for (const play of playsOf(yard, study)) played.add(play);
  },
  same(data) {
    const level = data as BounceData;
    const yard = parseYard(level);
    const study = yard && studyOf(yard);
    // Where the ball never comes, no height counts; where it only bumps into,
    // one that is too high is as good as the other.
    const ground = yard?.ground.map((z, i) =>
      study?.landed.has(i) ? z : study?.bumped.has(i) ? "#" : ".",
    );
    const plain =
      yard && study && ground
        ? { ...level, ground: rowsOf(yard.w, ground) }
        : level;
    const texts = TURNS.map((turn) => canonical(lying(plain, turn)));
    return texts.sort((a, b) => (a < b ? -1 : 1))[0];
  },
  effortOf,
  pool: () => ({ "easy boards": EASY_POOL }),
});

export const maker = (): Generator => bounce(new Set());
