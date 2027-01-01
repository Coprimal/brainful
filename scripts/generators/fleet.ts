// Makes boards of Fleet: ships laid at random so that none touch, the numbers
// that go with them, and numbers taken away for as long as the board keeps one
// answer that the aim's steps still find. How hard it is comes from the cells
// left open, the rounds of plain steps and the search.
import type { Ranked } from "../../src/core/level.ts";
import { direct, type FleetData } from "../../src/core/types/fleet.ts";
import { around, WATER } from "../../src/core/types/fleet-sim.ts";
import {
  bySteps,
  search,
  settled,
  startKnown,
} from "../../src/core/types/fleet-solve.ts";
import {
  type Shuffled,
  shuffler,
  TURNS,
  turnRows,
} from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";

type Range = readonly [least: number, most: number];

/** What the boards of an aim are like. */
type Shape = {
  /** A side of the board, and the fleets that go on it. */
  boards: readonly (readonly [side: number, ships: readonly number[]])[];
  /** Numbers are taken away until about this many are left, or none can go. */
  stop: Range;
  /** The most numbers a board may keep. */
  most: number;
  /** The effort, so that no two aims overlap. */
  effort: Range;
};

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  easy: {
    boards: [
      [4, [2, 1]],
      [4, [2, 2]],
      [4, [3, 1]],
      [5, [2, 2, 1]],
      [5, [3, 2]],
      [5, [3, 2, 1]],
    ],
    // `direct` bounds what goes (EASY_OPEN).
    stop: [0, 0],
    most: 25,
    effort: [0, 999],
  },
  medium: {
    boards: [
      [5, [3, 2, 1]],
      [5, [2, 2, 1]],
      [6, [3, 2, 1]],
      [6, [3, 2, 2, 1]],
      [6, [4, 2, 1]],
    ],
    // More than a hard board shows, so that the two do not look alike.
    stop: [10, 13],
    most: 16,
    effort: [1000, 1425],
  },
  hard: {
    boards: [
      [6, [4, 3, 2, 1, 1]],
      [6, [3, 2, 2, 1, 1]],
      [6, [4, 2, 2, 1, 1]],
      [6, [3, 3, 2, 1, 1]],
    ],
    // As the hand-made hard board: with fewer, most have no start.
    stop: [9, 9],
    most: 9,
    effort: [1426, 9999],
  },
};

/**
 * The rounds of plain steps that a hard board starts with, before one has to
 * look ahead: without them there is nothing to begin with but a guess.
 */
const HARD_ROUNDS = 3;

/** The cells an easy board leaves open; `direct` takes no more than 12. */
const EASY_OPEN: Range = [8, 12];

/** The ship cells of the fleet laid at random, or null when one does not fit. */
function laid(
  side: number,
  ships: readonly number[],
  shuffled: Shuffled,
): boolean[] | null {
  const on = Array<boolean>(side * side).fill(false);
  const starts = [...on.keys()].flatMap((i) => [
    [i, 1],
    [i, side],
  ]);
  for (const length of ships) {
    const free = (i: number) =>
      !on[i] && around(side, side, i).every((j) => !on[j]);
    const cells = shuffled(starts)
      .map(([i, step]) =>
        Array.from({ length }, (_, k) => i + k * step).filter(
          (c) =>
            c < on.length &&
            (step > 1 || Math.floor(c / side) === Math.floor(i / side)),
        ),
      )
      .find((way) => way.length === length && way.every(free));
    if (!cells) return null;
    for (const c of cells) on[c] = true;
  }
  return on;
}

const dataOf = (
  cells: readonly string[],
  side: number,
  ships: readonly number[],
): FleetData => ({
  rows: Array.from({ length: side }, (_, y) =>
    cells.slice(y * side, (y + 1) * side).join(""),
  ),
  ships: [...ships],
});

const proof = (data: FleetData) => search(data, 2);

const alone = ({ found, spent }: ReturnType<typeof proof>) =>
  found.length === 1 && !spent;

const openOf = (data: FleetData): number =>
  startKnown(data).filter((k) => k === null).length;

/** How often the cells that one number settles can all be written down, the
 * corners of the ship cells too, before that says no more. */
function roundsOf(data: FleetData): number {
  const known = [...startKnown(data)];
  for (let rounds = 0; ; rounds++) {
    const next = settled(data, known, true);
    if (next.length === 0) return rounds;
    for (const { i, ship } of next) known[i] = ship;
  }
}

/** Open cells, rounds, and the search; a log of what a search counts. */
const effortFrom = (data: FleetData, steps: number): number =>
  openOf(data) + 50 * roundsOf(data) + Math.round(500 * Math.log10(1 + steps));

/** Whether a row or column at the edge is all 0s: a line of water that the
 * board does not need. */
const bareEdge = (rows: readonly string[]): boolean =>
  TURNS.some((turn) => /^0+$/.test(turnRows(rows, turn)[0]));

const fleet: Generator = {
  make(next, aim) {
    const { boards, stop, most, effort: window } = SHAPES[aim];
    const shuffled = shuffler(next);
    const [side, ships] = boards[Math.floor(next() * boards.length)];
    const on = laid(side, ships, shuffled);
    if (!on) return { no: "fleet does not fit" };
    let cells = on.map((ship, i) =>
      ship ? WATER : String(around(side, side, i).filter((j) => on[j]).length),
    );
    const between = ([low, high]: Range) =>
      low + Math.floor(next() * (high - low + 1));
    const open = between(EASY_OPEN);
    // Each aim's own steps must still find the fleet; easy leaves few open.
    const finds = (data: FleetData) =>
      aim === "hard" ||
      (bySteps(data, aim === "medium") &&
        (aim === "medium" || openOf(data) <= open));
    const target = between(stop);
    let left = cells.filter((c) => c !== WATER).length;
    for (const i of shuffled([...cells.keys()])) {
      if (left === target) break;
      if (cells[i] === WATER) continue;
      const fewer = cells.map((c, j) => (j === i ? WATER : c));
      const data = dataOf(fewer, side, ships);
      if (!finds(data) || !alone(proof(data))) continue;
      cells = fewer;
      left--;
    }
    if (left > most) return { no: "too many numbers left" };
    const data = dataOf(cells, side, ships);
    if (bareEdge(data.rows)) return { no: "an edge of water" };
    const result = proof(data);
    if (!alone(result) || !finds(data)) return { no: "not one answer" };
    if (aim === "medium" && bySteps(data, false)) {
      return { no: "no need of the corners" };
    }
    if (aim === "hard" && bySteps(data, true)) {
      return { no: "no need to look ahead" };
    }
    if (aim !== "easy" && direct(data)) return { no: "may be easy" };
    if (aim === "hard" && roundsOf(data) < HARD_ROUNDS)
      return { no: "no plain start" };
    const effort = effortFrom(data, result.steps);
    if (effort < window[0] || effort > window[1]) {
      return { no: "outside its effort" };
    }
    return {
      data,
      effort,
      facts: {
        side,
        ships: ships.length,
        numbers: left,
        "cells without a number": openOf(data),
        rounds: roundsOf(data),
        steps: result.steps,
      },
    };
  },
  same(data) {
    const { rows, ships } = data as FleetData;
    const texts = TURNS.map((turn) => turnRows(rows, turn).join("/")).sort();
    return `${ships.join("")} ${texts[0]}`;
  },
  effortOf: (data) =>
    effortFrom(data as FleetData, proof(data as FleetData).steps),
};

export const maker = (): Generator => ({ ...fleet });
