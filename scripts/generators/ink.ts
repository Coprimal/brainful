// Makes boards of Days Ago: walls and drops at random, the ink is what the
// drops cover, and a board is kept when no other drops give the same ink. How
// hard it is comes from the search that proves it, and from the drops.
import type { Ranked } from "../../src/core/level.ts";
import { direct, type InkData } from "../../src/core/types/ink.ts";
import {
  type Paper,
  parsePaper,
  spread,
} from "../../src/core/types/ink-sim.ts";
import { BUDGET, plainOrder, search } from "../../src/core/types/ink-solve.ts";
import { shuffler, TURNS, turnRows } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";

type Range = readonly [least: number, most: number];

/** What the boards of an aim are like. */
type Shape = {
  sides: readonly number[];
  walls: Range;
  /** The ages of the drops, one of these at random. */
  ages: readonly (readonly number[])[];
  /** Whether some cell is covered by two drops. */
  overlap: boolean;
  /** The drops that no plain step places. */
  left: Range;
  /** The effort, so that no two aims overlap. */
  effort: Range;
  /** The most rows and columns without ink at the edges, all four together. */
  blank: number;
  /** One of the type's hand-made prompts, which name the number of drops. */
  prompt: string;
};

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  easy: {
    sides: [5],
    walls: [0, 0],
    ages: [
      [1, 1],
      [2, 1],
      [2, 2],
      [3, 1],
      [3, 2],
      [3, 3],
    ],
    overlap: false,
    left: [0, 0],
    effort: [0, 699],
    // Not none: too few boards are without.
    blank: 1,
    prompt:
      "Here is today's ink. Each day, a drop spreads by one cell up, down, left and right. Find the cell where each drop fell.",
  },
  medium: {
    sides: [6],
    walls: [2, 5],
    ages: [
      [3, 3, 2],
      [3, 2, 2],
      [3, 2, 1],
      [2, 2, 2],
      [2, 2, 1],
    ],
    overlap: true,
    left: [0, 0],
    effort: [700, 1199],
    blank: 0,
    prompt:
      "Here is today's ink. Each day, a drop spreads by one cell in all four directions, but never through a wall. Find the cell where each of the three drops fell.",
  },
  hard: {
    sides: [7, 8],
    walls: [1, 4],
    ages: [
      [3, 2, 2, 1, 1],
      [3, 3, 2, 1, 1],
      [3, 3, 2, 2, 1],
      [3, 2, 2, 2, 1],
    ],
    overlap: true,
    // One drop or more is placed by a plain step, so there is a way in.
    left: [2, 4],
    effort: [1600, 9999],
    blank: 0,
    prompt:
      "Five drops of ink fell, and each spreads by one cell a day in all four directions. Here is today's ink: find the cell where each drop fell. Ink from two drops can cover the same cell.",
  },
};

/** The search for a second set of drops, and its steps. */
function proof(data: unknown) {
  const paper = parsePaper(data) as Paper;
  return { paper, ...search(paper, 2) };
}

const effortFrom = (steps: number, drops: number): number =>
  Math.round(500 * Math.log10(steps)) + 100 * drops;

/** The map without the inkless lines at its edges: two maps that differ only
 * in where those lie look the same. */
function cut(rows: readonly string[]): string[] {
  let out = [...rows];
  // Turned by a quarter four times over, each side comes to the top once.
  for (let side = 0; side < 4; side++) {
    while (!out[0].includes("o")) out = out.slice(1);
    out = turnRows(out, 3);
  }
  return out;
}

/** How many rows and columns without ink are at the edges: the paper is larger
 * than the board needs by these. */
function blankLines(rows: readonly string[]): number {
  const inked = cut(rows);
  return rows.length + rows[0].length - inked.length - inked[0].length;
}

const ink: Generator = {
  make(next, aim) {
    const shape = SHAPES[aim];
    const shuffled = shuffler(next);
    const pick = <T>(list: readonly T[]): T =>
      list[Math.floor(next() * list.length)];
    const side = pick(shape.sides);
    const [least, most] = shape.walls;
    const walls = least + Math.floor(next() * (most - least + 1));
    const ages = pick(shape.ages);
    const order = shuffled([...Array(side * side).keys()]);
    const clean = order.map(() => ".");
    const cells = Array<string>(side * side).fill(".");
    for (const i of order.slice(0, walls)) cells[i] = "#";
    const paper = { w: side, h: side, cells };
    const spots = ages.map((age, n) => spread(paper, order[walls + n], age));
    const inked = new Set(spots.flat());
    const overlap = inked.size < spots.reduce((sum, s) => sum + s.length, 0);
    if (overlap !== shape.overlap) {
      return { no: overlap ? "spots overlap" : "spots apart" };
    }
    // The walls must turn some drop's ink, not only stand beside it.
    const turned = ages.some(
      (age, n) =>
        spread({ ...paper, cells: clean }, order[walls + n], age).length !==
        spots[n].length,
    );
    if (aim === "medium" && !turned) return { no: "walls turn nothing" };
    const rows = Array.from({ length: side }, (_, y) =>
      Array.from({ length: side }, (_, x) => {
        const i = y * side + x;
        return inked.has(i) ? "o" : cells[i];
      }).join(""),
    );
    if (blankLines(rows) > shape.blank) return { no: "an edge without ink" };
    const data: InkData = { rows, ages: [...ages] };
    const { paper: full, found, steps } = proof(data);
    // A spent search has not proven that there is no second answer.
    if (found.length !== 1 || steps >= BUDGET) return { no: "not one answer" };
    const left = plainOrder(full)?.left ?? 0;
    if (left < shape.left[0] || left > shape.left[1]) {
      return { no: left ? "plain steps stop" : "plain steps do it all" };
    }
    if (direct(data) !== (aim !== "hard")) return { no: "not as plain" };
    const effort = effortFrom(steps, ages.length);
    const [low, high] = shape.effort;
    if (effort < low || effort > high) return { no: "outside its effort" };
    return {
      data,
      effort,
      prompt: shape.prompt,
      facts: {
        side,
        drops: ages.length,
        walls,
        "drops no plain step places": left,
        steps,
      },
    };
  },
  same(data) {
    const { rows, ages } = data as InkData;
    const trimmed = cut(rows);
    const texts = TURNS.map((turn) => turnRows(trimmed, turn).join("/")).sort();
    return `${[...ages].sort().join("")} ${texts[0]}`;
  },
  effortOf(data) {
    const { paper, steps } = proof(data);
    return effortFrom(steps, paper.ages.length);
  },
};

export const maker = (): Generator => ({ ...ink });
