// Makes levels of Flashback: each round is a path over the grid. An easy one
// steps to the square beside, a medium one jumps about, a hard one crosses
// itself again and again. No two levels of a batch end in the same round.
import { canonical } from "../../src/core/canonical.ts";
import type { Ranked } from "../../src/core/level.ts";
import {
  direct,
  minSeconds,
  type RecallData,
} from "../../src/core/types/recall-sim.ts";
import { shuffler, TURNS, turnCell } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";

type Range = readonly [least: number, most: number];

/** The squares of a round, in the order they light up. */
type Order = readonly number[];

/** What the levels of an aim are like. */
type Shape = {
  size: Range;
  rounds: Range;
  /** How often the last round crosses itself, and the rounds before it. */
  last: Range;
  most: number;
  /** Whether every step goes to the square beside, or how many steps of a
   * round may go to a square that touches the one before. */
  steps: "beside" | number;
};

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  easy: {
    size: [3, 3],
    rounds: [3, 4],
    last: [0, 0],
    most: 0,
    steps: "beside",
  },
  medium: { size: [4, 4], rounds: [5, 5], last: [0, 1], most: 1, steps: 1 },
  // Crossings only ever make a hard round harder: no limit on them.
  hard: { size: [5, 6], rounds: [7, 8], last: [3, 99], most: 99, steps: 2 },
};

/** Tries for one round. */
const ROUND_TRIES = 300;

const xy = (c: number, size: number): readonly [number, number] => [
  c % size,
  Math.floor(c / size),
];

const apart = (a: number, b: number, size: number): Range => {
  const [[ax, ay], [bx, by]] = [xy(a, size), xy(b, size)];
  return [Math.abs(ax - bx), Math.abs(ay - by)];
};
const isBeside = (a: number, b: number, size: number): boolean =>
  apart(a, b, size).reduce((x, y) => x + y) === 1;
const touches = (a: number, b: number, size: number): boolean =>
  Math.max(...apart(a, b, size)) === 1;

type Dot = readonly [number, number];
const sideOf = (a: Dot, b: Dot, c: Dot): number =>
  Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
const liesOn = (a: Dot, b: Dot, p: Dot): boolean =>
  sideOf(a, b, p) === 0 &&
  [0, 1].every(
    (i) => p[i] >= Math.min(a[i], b[i]) && p[i] <= Math.max(a[i], b[i]),
  );
/** Whether the lines a to b and c to d have a point in common. */
const meet = (a: Dot, b: Dot, c: Dot, d: Dot): boolean =>
  (sideOf(a, b, c) * sideOf(a, b, d) < 0 &&
    sideOf(c, d, a) * sideOf(c, d, b) < 0) ||
  liesOn(a, b, c) ||
  liesOn(a, b, d) ||
  liesOn(c, d, a) ||
  liesOn(c, d, b);

/** The pairs of lines of the path that meet, apart from one line and the
 * next, which share a square anyway. */
function crossings(order: Order, size: number): number {
  const dots = order.map((c) => xy(c, size));
  let n = 0;
  for (let i = 0; i + 1 < dots.length; i++)
    for (let j = i + 2; j + 1 < dots.length; j++)
      if (meet(dots[i], dots[i + 1], dots[j], dots[j + 1])) n++;
  return n;
}

const touching = (order: Order, size: number): number =>
  order.filter((c, i) => i > 0 && touches(order[i - 1], c, size)).length;

function effortOf(data: unknown): number {
  const { size, rounds } = data as RecallData;
  const taps = rounds.reduce((sum, order) => sum + order.length, 0);
  return (
    30 * taps +
    500 * (size - 3) +
    40 * crossings(rounds[rounds.length - 1], size)
  );
}

/** A generator for one batch. */
export function maker(): Generator {
  /** The last rounds of all levels so far. */
  const ends = new Set<string>();
  const endOf = ({ size, rounds }: RecallData): string =>
    `${size} ${rounds[rounds.length - 1].join()}`;

  return {
    make(next, aim) {
      const shape = SHAPES[aim];
      const shuffled = shuffler(next);
      const draw = ([least, most]: Range) =>
        least + Math.floor(next() * (most - least + 1));
      const size = draw(shape.size);
      const count = draw(shape.rounds);
      const squares = Array.from({ length: size * size }, (_, i) => i);

      /** `n` squares, or null when the walk runs into a dead end. */
      const drawn = (n: number): Order | null => {
        if (shape.steps !== "beside") return shuffled(squares).slice(0, n);
        const order = [draw([0, squares.length - 1])];
        while (order.length < n) {
          const free = squares.filter(
            (c) => !order.includes(c) && isBeside(order.at(-1) ?? 0, c, size),
          );
          if (free.length === 0) return null;
          order.push(free[draw([0, free.length - 1])]);
        }
        return order;
      };
      const roundOf = (n: number): Order | null => {
        const isLast = n === count;
        for (let t = 0; t < ROUND_TRIES; t++) {
          const order = drawn(n);
          if (!order) continue;
          const crossed = crossings(order, size);
          if (isLast) {
            const [least, most] = shape.last;
            if (crossed < least || crossed > most) continue;
          } else if (crossed > shape.most) continue;
          if (
            shape.steps !== "beside" &&
            n > 2 &&
            touching(order, size) > shape.steps
          )
            continue;
          return order;
        }
        return null;
      };

      const rounds: number[][] = [];
      for (let n = 1; n <= count; n++) {
        const order = roundOf(n);
        if (!order) return { no: "no such round" };
        rounds.push([...order]);
      }
      const data: RecallData = { size, rounds };
      if (ends.has(endOf(data))) return { no: "ends like another" };
      if (aim === "easy" && !direct(data)) return { no: "not direct" };
      ends.add(endOf(data));

      const last = rounds[count - 1];
      return {
        data,
        effort: effortOf(data),
        timeLimit:
          aim === "hard"
            ? // Whole seconds, in fives: 7 fifths of the least there is.
              Math.max(90, Math.ceil((minSeconds(data) * 7) / 25) * 5)
            : 60,
        facts: {
          size,
          "squares in the last round": count,
          "crossings of the last round": crossings(last, size),
          "most crossings of a round": Math.max(
            ...rounds.map((order) => crossings(order, size)),
          ),
          "steps of the last round to a touching square": touching(last, size),
        },
      };
    },
    same(data) {
      const { size, rounds } = data as RecallData;
      const looks = TURNS.map((turn) =>
        canonical(
          rounds.map((order) =>
            order.map((c) => {
              const [x, y] = xy(c, size);
              const to = turnCell({ x, y }, size, size, turn);
              return to.y * size + to.x;
            }),
          ),
        ),
      );
      return `${size} ${looks.sort()[0]}`;
    },
    effortOf,
    known(data) {
      ends.add(endOf(data as RecallData));
    },
  };
}
