// Makes boards of Trail: a path that wanders through every cell, numbers along
// it, and numbers taken away for as long as it stays the only path. How hard a
// board is comes from what the plain rules leave open.
import { canonical } from "../../src/core/canonical.ts";
import type { Ranked } from "../../src/core/level.ts";
import type { Rating } from "../../src/core/rating.ts";
import {
  direct,
  exam,
  rate,
  schema,
  type TrailData,
} from "../../src/core/types/trail.ts";
import {
  blocked,
  type Cell,
  type Wall,
} from "../../src/core/types/trail-sim.ts";
import { search, settle } from "../../src/core/types/trail-solve.ts";
import { type Shuffled, shuffler, TURNS } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";

type Range = readonly [least: number, most: number];

/** What the boards of an aim are like. */
type Shape = {
  sides: readonly number[];
  /**
   * The share of the cells that have a number. Easy draws a share of it; the
   * others go down to the least, as far as `stretch` lets them.
   */
  numbers: Range;
  /**
   * The most cells between a number and the next; undefined: no limit. A longer
   * stretch is trial and error.
   */
  stretch?: number;
  /** The walls drawn, and those left when each of them is needed. */
  walls: Range;
  needed: Range;
  /** The effort, so that no two aims overlap. */
  effort: Range;
};

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  easy: {
    sides: [4],
    numbers: [0.19, 0.38],
    walls: [0, 0],
    needed: [0, 0],
    effort: [0, 399],
  },
  medium: {
    sides: [5, 6],
    numbers: [0.16, 0.28],
    stretch: 12,
    walls: [0, 0],
    needed: [0, 0],
    effort: [500, 1999],
  },
  hard: {
    sides: [7, 8],
    numbers: [0.14, 0.24],
    stretch: 18,
    walls: [10, 14],
    needed: [4, 10],
    effort: [2000, 9999],
  },
};

const PROMPT =
  "Draw one path through every cell, visiting the numbers in order.";
const WALLS_PROMPT = `${PROMPT} Walls block the way.`;

/** Steps of a search; a board that takes more is thrown away. */
const BUDGET = 200_000;
/** The least share of the sides that the plain rules settle, as on t-m01. */
const BEGINNING = 0.25;
/** The least rounds of these rules: more than the corners and what they give. */
const LEAST_ROUNDS = 3;
/** Changes of the first path for each cell, until nothing is left of it. */
const TWISTS = 10;

const beside = ([x, y]: Cell, [a, b]: Cell): boolean =>
  Math.abs(x - a) + Math.abs(y - b) === 1;

/** A random path through every cell of a square board. */
function wander(side: number, next: () => number): Cell[] {
  // Row by row, every other one backwards.
  let path = Array.from({ length: side * side }, (_, i): Cell => {
    const [x, y] = [i % side, Math.floor(i / side)];
    return [y % 2 ? side - 1 - x : x, y];
  });
  for (let i = 0; i < TWISTS * side * side; i++) {
    if (next() < 0.5) path.reverse();
    // The end joins a cell beside it, and the loop that makes opens there.
    const end = path.at(-1) as Cell;
    const ways = [...path.keys()].filter(
      (k) => k < path.length - 2 && beside(path[k], end),
    );
    const k = ways[Math.floor(next() * ways.length)];
    if (k === undefined) continue;
    path = [...path.slice(0, k + 1), ...path.slice(k + 1).reverse()];
  }
  return path;
}

/** Walls between cells that the path does not join. */
function wallsBy(path: readonly Cell[], count: number, shuffled: Shuffled) {
  const sides = path.flatMap((a, i) =>
    path
      .slice(i + 2)
      .filter((b) => beside(a, b))
      .map(
        (b): Wall => ({
          x: Math.min(a[0], b[0]),
          y: Math.min(a[1], b[1]),
          side: a[1] === b[1] ? "r" : "d",
        }),
      ),
  );
  return shuffled(sides).slice(0, count);
}

/**
 * Whether there is at most one path (here there always is one: that of the
 * board); undefined: not known within the budget. It asks for far more boards
 * than the type's own search can prove in time, so it also gives up where a
 * cell is left with no way in and out.
 */
function alone(data: TrailData): boolean | undefined {
  const { w, h, clues } = data;
  const count = w * h;
  const cells = Array.from(
    { length: count },
    (_, i): Cell => [i % w, Math.floor(i / w)],
  );
  const near = cells.map((a) =>
    [...cells.keys()].filter(
      (j) => beside(a, cells[j]) && !blocked(data, a, cells[j]),
    ),
  );
  /** The number of each cell; 0: none. */
  const numbers: number[] = cells.map(() => 0);
  for (const { x, y, n } of clues) numbers[y * w + x] = n;
  const last = numbers.indexOf(clues.length);
  const walked = cells.map(() => false);
  /** The cells that the path can still reach; it ends in the last number. */
  const reached = (from: number): number => {
    const found = new Uint8Array(count);
    const queue = [from];
    let all = 0;
    for (const i of queue)
      for (const j of near[i]) {
        if (walked[j] || found[j]) continue;
        found[j] = 1;
        all++;
        if (j !== last) queue.push(j);
      }
    return all;
  };
  /** Whether a cell beside the head must be next: too few other ways. */
  const isNow = (i: number): boolean => {
    let ways = 0;
    for (const j of near[i]) if (!walked[j]) ways++;
    return ways < (i === last ? 1 : 2);
  };
  let steps = 0;
  let paths = 0;
  const go = (at: number, next: number, left: number): void => {
    if (paths > 1 || steps > BUDGET) return;
    steps++;
    walked[at] = true;
    if (left === 0) paths++;
    else if (at !== last) {
      const free = near[at].filter((i) => !walked[i]);
      const now = free.filter(isNow);
      if (now.length < 2 && reached(at) === left)
        for (const i of now.length > 0 ? now : free) {
          const n = numbers[i];
          if (n === 0) go(i, next, left - 1);
          else if (n === next) go(i, next + 1, left - 1);
        }
    }
    walked[at] = false;
  };
  go(numbers.indexOf(1), 2, count - 1);
  if (paths > 1) return false;
  return steps > BUDGET ? undefined : true;
}

/** Whether the plain rules settle enough to begin with. */
function begins(data: TrailData): boolean {
  const { w, h, walls = [] } = data;
  const sides = w * (h - 1) + h * (w - 1) - walls.length;
  return settle(data).open <= (1 - BEGINNING) * sides;
}

function effortOf(data: unknown): number {
  const d = data as TrailData;
  const { rounds, open } = settle(d);
  const { steps } = search(d, 2, BUDGET);
  return (
    d.w * d.h + 20 * rounds + 30 * open + Math.round(100 * Math.log10(steps))
  );
}

const trail: Generator = {
  make(next, aim) {
    const {
      sides,
      numbers,
      stretch = Infinity,
      walls,
      needed,
      effort: window,
    } = SHAPES[aim];
    const shuffled = shuffler(next);
    const between = ([least, most]: Range) => least + next() * (most - least);
    const side = sides[Math.floor(next() * sides.length)];
    const path = wander(side, next);
    let blocks = wallsBy(path, Math.round(between(walls)), shuffled);
    let at = [...path.keys()];
    const dataOf = (
      numbered: readonly number[],
      kept: readonly Wall[],
    ): TrailData => ({
      w: side,
      h: side,
      clues: numbered.map((i, k) => ({
        x: path[i][0],
        y: path[i][1],
        n: k + 1,
      })),
      ...(kept.length > 0 && { walls: [...kept] }),
    });
    // A board may keep numbers that it could do without.
    const target =
      aim === "easy"
        ? Math.round(at.length * between(numbers))
        : Math.ceil(at.length * numbers[0]);
    for (const i of shuffled(at.slice(1, -1))) {
      if (at.length === target) break;
      const fewer = at.filter((j) => j !== i);
      const isLong = (j: number, k: number) =>
        k > 0 && j - fewer[k - 1] - 1 > stretch;
      if (fewer.some(isLong)) continue;
      const data = dataOf(fewer, blocks);
      if (aim === "easy" ? !direct(data) : !begins(data)) continue;
      const only = alone(data);
      if (only === undefined) return { no: "out of budget" };
      if (only) at = fewer;
    }
    if (at.length > path.length * numbers[1]) return { no: "too many numbers" };
    // Without a wall there are more paths, never fewer: a number or a wall that
    // was needed once stays needed, so one round is enough.
    for (const wall of blocks) {
      const fewer = blocks.filter((other) => other !== wall);
      const only = alone(dataOf(at, fewer));
      if (only === undefined) return { no: "out of budget" };
      if (only) blocks = fewer;
    }
    if (blocks.length < needed[0] || blocks.length > needed[1]) {
      return { no: "too few or too many walls are needed" };
    }
    const data = schema.parse(dataOf(at, blocks));
    if (direct(data) !== (aim === "easy")) {
      return { no: aim === "easy" ? "not direct" : "too plain" };
    }
    const { rounds, open } = settle(data);
    if (aim !== "easy" && (rounds < LEAST_ROUNDS || !begins(data))) {
      return { no: "no beginning" };
    }
    // The effort counts the steps of the type's own search.
    if (search(data, 2, BUDGET).spent) return { no: "out of budget" };
    const effort = effortOf(data);
    if (effort < window[0] || effort > window[1]) {
      return { no: "outside its effort" };
    }
    return {
      data,
      effort,
      prompt: blocks.length > 0 ? WALLS_PROMPT : PROMPT,
      facts: {
        side,
        numbers: at.length,
        walls: blocks.length,
        rounds,
        "sides left open": open,
        rate: (rate(data) as Rating).score,
      },
    };
  },
  same: (data) =>
    TURNS.map((turn) =>
      canonical(schema.parse(exam.vary(data, turn, (list) => [...list]))),
    )
      .sort()
      .at(0) as string,
  effortOf,
};

export const maker = (): Generator => ({ ...trail });
