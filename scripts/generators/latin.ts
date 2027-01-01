// Makes boards of More or Less: a full square, and of it a few givens and true
// signs between neighbours, as many as the size table asks, so a board has
// clues to spare. Single numbers fill an easy board. On medium and hard, signs
// are taken away only while the board stays within the tries of its band.
import type { Ranked } from "../../src/core/level.ts";
import {
  direct,
  exam,
  type LatinData,
  unique,
} from "../../src/core/types/latin.ts";
import { EMPTY } from "../../src/core/types/latin-sim.ts";
import { work } from "../../src/core/types/latin-solve.ts";
import { lookOf, type Shuffled, shuffler, TURNS } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";

type Range = readonly [least: number, most: number];

type Shape = {
  n: number;
  givens: Range;
  /** What a board keeps. */
  signs: Range;
  /** The window of the aim, so that no band reaches into the next one. */
  effort: Range;
  /** The most numbers a player has to try and drop (`triesOf`). */
  tries: number;
};

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  easy: { n: 4, givens: [3, 5], signs: [4, 6], effort: [0, 250], tries: 0 },
  // The hand-made medium level is 1136 and the hard one 2046.
  medium: {
    n: 5,
    givens: [2, 4],
    signs: [9, 11],
    effort: [400, 1200],
    tries: 0,
  },
  hard: {
    n: 6,
    givens: [2, 4],
    signs: [16, 18],
    effort: [1300, 3100],
    tries: 2,
  },
};

/** An easy board cannot be filled without any one of this many signs. */
const NEEDED_SIGNS = 2;
/** How a board is turned into the other count: as it is and from the top. */
const COUNTS: readonly Shuffled[] = [
  (list) => [...list],
  (list) => [...list].reverse(),
];

const between = (next: () => number, [least, most]: Range): number =>
  least + Math.floor(next() * (most - least + 1));

/** A full square as rows of numbers, each row drawn in a random order. */
function filled(n: number, shuffled: Shuffled): string[] {
  const numbers = Array.from({ length: n }, (_, i) => String(i + 1));
  const grow = (rows: string[], row: string): string[] | null => {
    if (rows.length === n) return rows;
    if (row.length === n) return grow([...rows, row], "");
    for (const v of shuffled(numbers)) {
      if (row.includes(v) || rows.some((other) => other[row.length] === v)) {
        continue;
      }
      const full = grow(rows, row + v);
      if (full) return full;
    }
    return null;
  };
  return grow([], "") ?? [];
}

/** Every pair of neighbours, with the sign that the square makes true. */
const signsOf = (square: readonly string[]): LatinData["signs"] =>
  square.flatMap((row, y) =>
    [...row].flatMap((v, x) =>
      (["r", "d"] as const).flatMap((side) => {
        const other = side === "r" ? row[x + 1] : square[y + 1]?.[x];
        if (other === undefined) return [];
        return [{ x, y, side, kind: v > other ? (">" as const) : "<" }];
      }),
    ),
  );

const givensOf = ({ givens }: LatinData): number =>
  givens.join("").replaceAll(EMPTY, "").length;

const effortOf = (data: unknown): number => {
  const d = data as LatinData;
  const { rounds, branches } = work(d);
  const empty = d.n * d.n - givensOf(d);
  return empty + 20 * rounds + Math.round(1000 * Math.log10(1 + branches));
};

/** The givens of the square at these cells, the others empty. */
const shown = (
  square: readonly string[],
  cells: ReadonlySet<number>,
): string[] =>
  square.map((row, y) =>
    [...row]
      .map((v, x) => (cells.has(y * row.length + x) ? v : EMPTY))
      .join(""),
  );

/** The longest run of cells that climbs from sign to sign. */
function chainOf({ n, signs }: LatinData): number {
  const below = new Map<number, number[]>();
  for (const { x, y, side, kind } of signs) {
    const here = y * n + x;
    const there = side === "r" ? here + 1 : here + n;
    const [large, small] = kind === ">" ? [here, there] : [there, here];
    below.set(large, [...(below.get(large) ?? []), small]);
  }
  const height = (i: number): number =>
    1 + Math.max(0, ...(below.get(i) ?? []).map(height));
  return Math.max(0, ...[...below.keys()].map(height));
}

/**
 * The fewest numbers that must be tried in a cell, and dropped since they lead
 * to a clash, until plain steps fill the board: the bounds that signs set, a
 * cell with one number left, a number with one cell left. Infinity above
 * `most`. Every order of tries is looked at, so a turned board has the same
 * number. A board with a number has one solution.
 */
export function triesOf({ n, givens, signs }: LatinData, most: number): number {
  const lines = Array.from({ length: n }, (_, i) => [
    Array.from({ length: n }, (_, k) => i * n + k),
    Array.from({ length: n }, (_, k) => k * n + i),
  ]).flat();
  const pairs = signs.map(({ x, y, side, kind }) => {
    const here = y * n + x;
    const there = side === "r" ? here + 1 : here + n;
    return kind === ">" ? [here, there] : [there, here];
  });
  const single = (mask: number) => (mask & (mask - 1)) === 0;
  /** Narrows the numbers (bit v - 1) of each cell; false on a clash. */
  const settle = (cells: number[]): boolean => {
    let changed = true;
    const keep = (i: number, mask: number) => {
      if ((cells[i] & mask) === cells[i]) return;
      cells[i] &= mask;
      changed = true;
    };
    while (changed) {
      changed = false;
      for (const [large, small] of pairs) {
        // Above the least of the smaller cell, below the most of the larger.
        keep(large, ~(((cells[small] & -cells[small]) << 1) - 1));
        keep(small, (1 << (31 - Math.clz32(cells[large]))) - 1);
        if (!cells[large] || !cells[small]) return false;
      }
      for (const line of lines) {
        for (const i of line) {
          if (!single(cells[i])) continue;
          for (const j of line) if (j !== i) keep(j, ~cells[i]);
        }
        for (let bit = 1; bit < 1 << n; bit <<= 1) {
          const places = line.filter((i) => cells[i] & bit);
          if (places.length === 0) return false;
          if (places.length === 1) keep(places[0], bit);
        }
      }
      // Two cells of a line had the same one number.
      if (cells.includes(0)) return false;
    }
    return true;
  };
  /** The boards after one try: a number that clashes, dropped. */
  const after = (cells: number[]): number[][] =>
    cells.flatMap((mask, i) => {
      const boards: number[][] = [];
      for (let rest = single(mask) ? 0 : mask; rest; rest &= rest - 1) {
        const trial = cells.slice();
        trial[i] = rest & -rest;
        if (settle(trial)) continue;
        const next = cells.slice();
        next[i] &= ~(rest & -rest);
        if (settle(next)) boards.push(next);
      }
      return boards;
    });

  const start = [...givens.join("")].map((v) =>
    v === EMPTY ? (1 << n) - 1 : 1 << (Number(v) - 1),
  );
  let boards = settle(start) ? [start] : [];
  for (let tries = 0; tries <= most && boards.length > 0; tries++) {
    if (boards.some((cells) => cells.every(single))) return tries;
    if (tries === most) break;
    boards = [
      ...new Map(boards.flatMap(after).map((b) => [b.join(), b])).values(),
    ];
  }
  return Number.POSITIVE_INFINITY;
}

/** Whether a row or a column is given whole, with nothing to do in it. */
const solved = ({ n, givens }: LatinData): boolean =>
  Array.from({ length: n }, (_, i) => [
    givens[i],
    givens.map((row) => row[i]).join(""),
  ])
    .flat()
    .some((line) => !line.includes(EMPTY));

/** Whether a sign stands between two givens, where it tells nothing. */
const wasted = ({ givens, signs }: LatinData): boolean =>
  signs.some(({ x, y, side }) => {
    const [ox, oy] = side === "r" ? [x + 1, y] : [x, y + 1];
    return givens[y][x] !== EMPTY && givens[oy][ox] !== EMPTY;
  });

const latin: Generator = {
  make(next, aim) {
    const {
      n,
      givens: drawn,
      signs: kept,
      effort: window,
      tries,
    } = SHAPES[aim];
    const shuffled = shuffler(next);
    const square = filled(n, shuffled);
    const cells = new Set(
      shuffled(Array.from({ length: n * n }, (_, i) => i)).slice(
        0,
        between(next, drawn),
      ),
    );
    const givens = shown(square, cells);
    let signs = shuffled(signsOf(square));
    let dropped = 0;
    if (aim === "easy") {
      signs = signs.slice(0, between(next, kept));
    } else {
      signs = signs.filter((sign) => !wasted({ n, givens, signs: [sign] }));
      const holds = () => {
        const count = triesOf({ n, givens, signs }, tries);
        if (count <= tries) dropped = count;
        return count <= tries;
      };
      if (!holds()) return { no: "too many tries with every sign" };
      const target = between(next, kept);
      for (const sign of signs) {
        if (signs.length === target) break;
        const before = signs;
        signs = signs.filter((other) => other !== sign);
        if (!holds()) signs = before;
      }
    }
    signs.sort((a, b) => a.y - b.y || a.x - b.x || (a.side < b.side ? -1 : 1));
    const data: LatinData = { n, givens, signs };
    if (signs.length < kept[0] || signs.length > kept[1]) {
      return { no: "signs" };
    }
    if (solved(data)) return { no: "a line given whole" };
    if (wasted(data)) return { no: "a sign between two givens" };
    if (aim === "easy" ? !direct(data) : unique(data) !== "unique") {
      return { no: "unfair" };
    }
    if (aim !== "easy" && direct(data)) return { no: "no guess needed" };
    // Else the givens alone show the way, and the signs are only decoration.
    if (
      aim === "easy" &&
      signs.filter(
        (sign) =>
          !direct({ ...data, signs: signs.filter((other) => other !== sign) }),
      ).length < NEEDED_SIGNS
    ) {
      return { no: "too few signs needed" };
    }
    const chain = chainOf(data);
    if (aim === "hard" && chain < 3) return { no: "no chain of signs" };
    const effort = effortOf(data);
    const [low, high] = window;
    if (effort < low || effort > high) return { no: "outside the window" };
    const { rounds, branches } = work(data);
    return {
      data,
      effort,
      prompt: `Fill each row and column with 1 to ${n} once, so that every sign is true.`,
      facts: {
        size: n,
        givens: givensOf(data),
        signs: signs.length,
        "longest chain": chain,
        rounds,
        branches,
        "numbers dropped": dropped,
      },
    };
  },
  same: (data) =>
    TURNS.flatMap((turn) =>
      COUNTS.map((from) => lookOf(exam, exam.vary(data, turn, from))),
    ).sort()[0],
  effortOf,
};

export const maker = (): Generator => ({ ...latin });
