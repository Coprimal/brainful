// Makes boards of Gems: a way to lay the gems, regions grown around them, and
// cells that change their region until there is no other way. How hard a board is
// comes from its size, and from how far crossing out alone goes.
import { canonical } from "../../src/core/canonical.ts";
import type { Ranked } from "../../src/core/level.ts";
import {
  direct,
  exam,
  type GemsData,
  unique,
} from "../../src/core/types/gems.ts";
import { type Gem, levelProblem } from "../../src/core/types/gems-sim.ts";
import {
  crossOut,
  guessesOf,
  search,
} from "../../src/core/types/gems-solve.ts";
import {
  relabel,
  type Shuffled,
  shuffler,
  TURNS,
} from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";

/** What the boards of an aim are like. */
type Shape = {
  sizes: readonly number[];
  /** Whether gems have to be tried where crossing out comes to its end. */
  guess: boolean;
  /** The effort, so that no two aims overlap. */
  effort: readonly [least: number, most: number];
};

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  easy: { sizes: [5], guess: false, effort: [0, 299] },
  medium: { sizes: [6, 7], guess: false, effort: [300, 749] },
  hard: { sizes: [8, 9], guess: true, effort: [750, 9999] },
};

const LETTERS = [..."ABCDEFGHI"];
/** The smallest region: one of a single cell would give its gem away. */
const LEAST_CELLS = 2;
/** The largest share of the cells that is left when a guess is due. */
const MOST_LEFT = 0.5;
/** So many ways to lay the gems are looked at for each change. */
const WAYS = 20;
/** Changes of a region until there is one way to lay the gems. */
const REPAIRS = 200;
/** More changes, each kept when it does not lower the effort. */
const SEARCHES = 20;

/** Whether the steps to the answer are of the kind wanted. */
function suits(data: GemsData, guess: boolean): boolean {
  const { left } = crossOut(data);
  return guess
    ? left > data.n && left <= MOST_LEFT * data.n ** 2
    : left === data.n;
}

/** The gems' columns so far, row by row, and the rest: none beside another. */
function columns(
  n: number,
  shuffled: Shuffled,
  laid: readonly number[] = [],
): number[] | null {
  if (laid.length === n) return [...laid];
  const last = laid.at(-1) ?? -2;
  for (const x of shuffled([...Array(n).keys()])) {
    if (laid.includes(x) || Math.abs(x - last) === 1) continue;
    const all = columns(n, shuffled, [...laid, x]);
    if (all) return all;
  }
  return null;
}

/** The cells beside cell `i` of an n x n board. */
const beside = (n: number, i: number): number[] => [
  ...(i % n > 0 ? [i - 1] : []),
  ...(i % n < n - 1 ? [i + 1] : []),
  ...(i >= n ? [i - n] : []),
  ...(i < n * (n - 1) ? [i + n] : []),
];

/** Regions that grow around the gems, one cell at a time. */
function grown(n: number, gems: readonly Gem[], next: () => number): string {
  const cells = Array<string>(n * n).fill("");
  for (const [k, [x, y]] of gems.entries()) cells[y * n + x] = LETTERS[k];
  for (;;) {
    const edge = [...cells.keys()].filter(
      (i) => !cells[i] && beside(n, i).some((j) => cells[j]),
    );
    if (edge.length === 0) return cells.join("");
    const i = edge[Math.floor(next() * edge.length)];
    const near = beside(n, i).flatMap((j) => cells[j] || []);
    cells[i] = near[Math.floor(next() * near.length)];
  }
}

const dataOf = (n: number, cells: string): GemsData => ({
  n,
  regions: Array.from({ length: n }, (_, y) => cells.slice(y * n, (y + 1) * n)),
});

/** The same with cell `i` in a region beside it, for each that leaves it whole. */
function moved(n: number, cells: string, i: number): string[] {
  const near = new Set(beside(n, i).map((j) => cells[j]));
  near.delete(cells[i]);
  if (cells.split(cells[i]).length - 1 <= LEAST_CELLS) return [];
  return [...near]
    .map((letter) => cells.slice(0, i) + letter + cells.slice(i + 1))
    .filter((other) => levelProblem(dataOf(n, other)) === undefined);
}

function effortOf(data: unknown): number {
  const d = data as GemsData;
  return (
    d.n ** 2 +
    50 * crossOut(d).rounds +
    Math.round(1000 * Math.log10(1 + guessesOf(d)))
  );
}

const gems: Generator = {
  make(next, aim) {
    const { sizes, guess, effort: window } = SHAPES[aim];
    const shuffled = shuffler(next);
    const n = sizes[Math.floor(next() * sizes.length)];
    const answer = (columns(n, shuffled) ?? []).map((x, y): Gem => [x, y]);
    const laid = new Set(answer.map(([x, y]) => y * n + x));
    let cells = grown(n, answer, next);
    for (let i = 0; ; i++) {
      // A cell of another way that changes its region puts two of that way's
      // gems into one.
      const others = search(dataOf(n, cells), WAYS)
        .found.map((way) => way.map(([x, y]) => y * n + x))
        .filter((way) => way.some((cell) => !laid.has(cell)));
      if (others.length === 0) break;
      const [changed] = shuffled(
        others
          .flat()
          .filter((cell) => !laid.has(cell))
          .flatMap((cell) => moved(n, cells, cell)),
      );
      if (!changed || i === REPAIRS) return { no: "more than one way" };
      cells = changed;
    }
    const free = [...cells].flatMap((_, i) => (laid.has(i) ? [] : i));
    for (let i = 0; i < SEARCHES && aim !== "easy"; i++) {
      const [changed] = shuffled(
        moved(n, cells, free[Math.floor(next() * free.length)]),
      );
      if (!changed) continue;
      const [was, is] = [cells, changed].map((text) => dataOf(n, text));
      if (unique(is) !== "unique") continue;
      const gain = Number(suits(is, guess)) - Number(suits(was, guess));
      if (gain > 0 || (gain === 0 && effortOf(is) >= effortOf(was))) {
        cells = changed;
      }
    }
    const data = dataOf(n, cells);
    if (!suits(data, guess)) {
      return { no: guess ? "no guess, or no beginning" : "a guess" };
    }
    const sizesOf = LETTERS.slice(0, n).map((c) => cells.split(c).length - 1);
    const smallest = Math.min(...sizesOf);
    if (smallest < LEAST_CELLS) return { no: "a region of one cell" };
    if (aim === "easy" && !direct(data)) return { no: "not direct" };
    const effort = effortOf(data);
    if (effort < window[0] || effort > window[1]) {
      return { no: "outside its effort" };
    }
    const { rounds, left } = crossOut(data);
    return {
      data,
      effort,
      facts: {
        n,
        rounds,
        left,
        guesses: guessesOf(data),
        "smallest region": smallest,
      },
    };
  },
  same: (data) =>
    TURNS.map((turn) => {
      const { n, regions } = exam.vary(data, turn, (list) => [
        ...list,
      ]) as GemsData;
      // The letters in the order they appear.
      const found = [...new Set(regions.join(""))];
      return canonical({ n, regions: regions.map(relabel(found, LETTERS)) });
    })
      .sort()
      .at(0) as string,
  effortOf,
};

export const maker = (): Generator => ({ ...gems });
