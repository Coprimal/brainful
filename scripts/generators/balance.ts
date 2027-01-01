// Makes boards of Balance: a full grid, true marks between some neighbours, and
// then givens and marks taken away for as long as the aim's own test holds: on
// easy and medium single cells still fill the grid, on hard it still has one
// solution. So no clue of a board can be left out. A hard board is kept only
// when a few symbols, tried one at a time, are enough to solve it.
import type { Ranked } from "../../src/core/level.ts";
import {
  type BalanceData,
  direct,
  exam,
  unique,
} from "../../src/core/types/balance.ts";
import { EMPTY } from "../../src/core/types/balance-sim.ts";
import { tries, work } from "../../src/core/types/balance-solve.ts";
import { lookOf, type Shuffled, shuffler, TURNS } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";

type Range = readonly [least: number, most: number];

type Shape = {
  n: number;
  /** The marks drawn, and the least of them that a board must keep. */
  drawn: Range;
  keeps: number;
  /**
   * The window of the aim: the hand-made easy level is 133 and the medium one
   * 191, so that no band reaches into the next one.
   */
  effort: Range;
};

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  easy: { n: 4, drawn: [2, 4], keeps: 1, effort: [0, 150] },
  medium: { n: 6, drawn: [6, 10], keeps: 3, effort: [200, 600] },
  hard: { n: 8, drawn: [12, 18], keeps: 5, effort: [700, 9999] },
};

/** The most symbols a player has to try and drop (`tries`). */
const MOST_TRIES = 3;
/** A cap on cost: a board whose solver guesses more is not looked at. */
const MOST_BRANCHES = 100;
/** The two names of the symbols, as they are and swapped. */
const NAMES: readonly Shuffled[] = [
  (list) => [...list],
  (list) => [...list].reverse(),
];

/** A full grid as rows of `0` and `1`, each row drawn in a random order. */
function filled(n: number, shuffled: Shuffled): string[] {
  const rows = Array.from({ length: 1 << n }, (_, i) =>
    i.toString(2).padStart(n, "0"),
  ).filter(
    (row) => !/000|111/.test(row) && row.replaceAll("0", "").length === n / 2,
  );
  const fits = (grid: readonly string[], row: string) =>
    [...row].every((v, x) => {
      const column = `${grid.map((other) => other[x]).join("")}${v}`;
      return (
        !column.endsWith(v.repeat(3)) && column.split(v).length - 1 <= n / 2
      );
    });
  const grow = (grid: string[]): string[] | null => {
    if (grid.length === n) return grid;
    for (const row of shuffled(rows)) {
      if (!fits(grid, row)) continue;
      const full = grow([...grid, row]);
      if (full) return full;
    }
    return null;
  };
  return grow([]) ?? [];
}

const effortOf = (data: unknown): number => {
  const { givens } = data as BalanceData;
  const empty = givens.join("").split(EMPTY).length - 1;
  const { rounds, branches } = work(data as BalanceData);
  return empty + 20 * rounds + Math.round(1000 * Math.log10(1 + branches));
};

const balance: Generator = {
  make(next, aim) {
    const {
      n,
      drawn: [least, most],
      keeps,
      effort: [low, high],
    } = SHAPES[aim];
    const shuffled = shuffler(next);
    const grid = filled(n, shuffled);
    const cells = Array.from({ length: n * n }, (_, i) => ({
      x: i % n,
      y: Math.floor(i / n),
    }));
    const edges = cells.flatMap(({ x, y }) => [
      ...(x + 1 < n ? [{ x, y, side: "r" as const }] : []),
      ...(y + 1 < n ? [{ x, y, side: "d" as const }] : []),
    ]);
    let marks = shuffled(edges)
      .slice(0, least + Math.floor(next() * (most - least + 1)))
      .map((edge) => {
        const { x, y, side } = edge;
        const other = side === "r" ? grid[y][x + 1] : grid[y + 1][x];
        return {
          ...edge,
          kind: grid[y][x] === other ? ("=" as const) : ("x" as const),
        };
      });
    const holds = (data: BalanceData) =>
      aim === "hard" ? unique(data) === "unique" : direct(data);

    let givens = grid;
    for (const { x, y } of shuffled(cells)) {
      const fewer = givens.map((row, r) =>
        r === y ? row.slice(0, x) + EMPTY + row.slice(x + 1) : row,
      );
      if (holds({ n, givens: fewer, marks })) givens = fewer;
    }
    for (const mark of shuffled(marks)) {
      const fewer = marks.filter((other) => other !== mark);
      if (holds({ n, givens, marks: fewer })) marks = fewer;
    }
    if (marks.length < keeps) return { no: "too few marks" };
    marks.sort((a, b) => a.y - b.y || a.x - b.x || (a.side < b.side ? -1 : 1));
    const data: BalanceData = { n, givens, marks };
    if (!holds(data)) return { no: "unfair" };
    if (aim === "hard" && direct(data)) return { no: "no guess needed" };
    const { rounds, branches } = work(data);
    if (branches > MOST_BRANCHES) return { no: "too many guesses" };
    const dropped = tries(data);
    if (dropped === Number.POSITIVE_INFINITY) {
      return { no: "a guess within a guess" };
    }
    if (dropped > MOST_TRIES) return { no: "too many tries" };
    const effort = effortOf(data);
    if (effort < low || effort > high) return { no: "outside the window" };
    return {
      data,
      effort,
      facts: {
        size: n,
        givens: n * n - givens.join("").split(EMPTY).length + 1,
        marks: marks.length,
        rounds,
        branches,
        "symbols dropped": dropped,
      },
    };
  },
  same: (data) =>
    TURNS.flatMap((turn) =>
      NAMES.map((names) => lookOf(exam, exam.vary(data, turn, names))),
    ).sort()[0],
  effortOf,
};

export const maker = (): Generator => ({ ...balance });
