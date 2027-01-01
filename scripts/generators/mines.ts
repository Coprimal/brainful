// Makes boards of Minesweeper: mines and an opening at random, kept when a
// careful player gets to the end without a guess by the steps of the aim. How
// hard it is comes from the cells to open and the steps that go beyond one
// number.
import type { Ranked } from "../../src/core/level.ts";
import { direct, type MinesData } from "../../src/core/types/mines.ts";
import {
  countsOf,
  MINE,
  mineCells,
  minesOf,
} from "../../src/core/types/mines-sim.ts";
import { climb, startKnown } from "../../src/core/types/mines-solve.ts";
import { shuffler, TURNS, turnRows } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";

type Range = readonly [least: number, most: number];

/** What the boards of an aim are like. */
type Shape = {
  side: number;
  mines: number;
  /** The safe cells that the opening leaves closed. */
  toOpen: Range;
  /** Rounds that compare two numbers. */
  two: Range;
  /** Rounds that need every way to lay the mines. */
  all: Range;
  /** The effort, so that no two aims overlap. */
  effort: Range;
};

const ANY = Number.POSITIVE_INFINITY;

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  easy: {
    side: 5,
    mines: 3,
    // One or two cells would be no puzzle.
    toOpen: [3, 8],
    two: [0, 0],
    all: [0, 0],
    effort: [0, 99],
  },
  medium: {
    side: 6,
    mines: 5,
    toOpen: [6, 10],
    two: [1, 1],
    all: [0, 0],
    effort: [100, 199],
  },
  hard: {
    side: 8,
    mines: 12,
    toOpen: [20, 52],
    two: [2, ANY],
    all: [1, ANY],
    effort: [400, 9999],
  },
};

/** Cells to open, the steps beyond one number, and the search's. */
function effortOf(data: unknown): number {
  const d = data as MinesData;
  const { rounds, steps } = climb(d);
  return (
    toOpenOf(d) + 100 * (rounds[1] + 2 * rounds[2] + 3 * rounds[3]) + steps
  );
}

/** The safe cells still closed at the start. */
const toOpenOf = (d: MinesData): number =>
  startKnown(d).filter((k) => k === null).length - mineCells(d).length;

/** What the player sees and what is under it: the mines, and the cells open
 * at the start. Which of them was the first does not show. */
function same(data: unknown): string {
  const d = data as MinesData;
  const known = startKnown(d);
  const mines = minesOf(d);
  const w = d.rows[0].length;
  const cells = mines.map((mine, i) =>
    mine ? MINE : known[i] === false ? "o" : ".",
  );
  const rows = d.rows.map((_, y) => cells.slice(y * w, (y + 1) * w).join(""));
  return TURNS.map((turn) => turnRows(rows, turn).join("/"))
    .sort()
    .at(0) as string;
}

const mines: Generator = {
  make(next, aim) {
    const shape = SHAPES[aim];
    const { side, effort: window } = shape;
    const shuffled = shuffler(next);
    const cells = Array<string>(side * side).fill(".");
    for (const i of shuffled([...cells.keys()]).slice(0, shape.mines)) {
      cells[i] = MINE;
    }
    const rows = Array.from({ length: side }, (_, y) =>
      cells.slice(y * side, (y + 1) * side).join(""),
    );
    const counts = countsOf({ rows, start: 0 });
    const empty = [...cells.keys()].filter(
      (i) => cells[i] !== MINE && counts[i] === 0,
    );
    if (empty.length === 0) return { no: "no cell to start on" };
    const data: MinesData = {
      rows,
      start: empty[Math.floor(next() * empty.length)],
    };
    const within = (n: number, [least, most]: Range) => n >= least && n <= most;
    const toOpen = toOpenOf(data);
    if (!within(toOpen, shape.toOpen)) return { no: "cells to open" };
    const { end, rounds, steps } = climb(data);
    if (end !== "solved") return { no: "needs a guess" };
    if (
      !within(rounds[1], shape.two) ||
      !within(rounds[2] + rounds[3], shape.all)
    ) {
      return { no: "other steps" };
    }
    if (aim === "easy" && !direct(data)) return { no: "not direct" };
    const effort = effortOf(data);
    if (effort < window[0] || effort > window[1]) {
      return { no: "outside its effort" };
    }
    return {
      data,
      effort,
      facts: {
        side,
        mines: shape.mines,
        "cells to open": toOpen,
        "rounds of one number": rounds[0],
        "rounds of two numbers": rounds[1],
        "rounds of every way": rounds[2] + rounds[3],
        steps,
      },
    };
  },
  same,
  effortOf,
};

export const maker = (): Generator => ({ ...mines });
