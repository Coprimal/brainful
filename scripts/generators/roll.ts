// Makes boards of Rolling Die: a random floor, start and marks, kept when the
// fewest rolls that meet all marks fit the aim.
import type { Ranked } from "../../src/core/level.ts";
import { direct, type RollData, solution } from "../../src/core/types/roll.ts";
import { MIN_SIDE } from "../../src/core/types/roll-sim.ts";
import { turnRows } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";

type Range = readonly [least: number, most: number];

/** What the boards of an aim are like. */
type Shape = {
  side: Range;
  /** Cells that are left out. */
  walls: Range;
  marks: Range;
  rolls: Range;
  /** Rolls beyond the walk to the marks that no die would need. */
  around: number;
};

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  easy: {
    side: [3, 3],
    walls: [0, 1],
    marks: [1, 2],
    // One roll is no puzzle.
    rolls: [2, 4],
    around: 0,
  },
  medium: {
    side: [4, 4],
    walls: [0, 3],
    marks: [1, 1],
    rolls: [4, 7],
    around: 2,
  },
  hard: {
    side: [5, 6],
    walls: [2, 8],
    marks: [2, 3],
    // Longer ways would be a band above hard.
    rolls: [10, 20],
    around: 0,
  },
};

/** The efforts of each aim, set around the hand-made levels. */
const EFFORTS: Readonly<Record<Ranked, Range>> = {
  easy: [0, 550],
  medium: [600, 900],
  hard: [1_100, 9_999],
};

const PER_ROLL = 100;
/** Small enough that two marks close by stay below a board with a way round. */
const PER_MORE_MARK = 100;
const PER_AROUND = 50;

const isMark = (c: string) => c >= "1" && c <= "6";

/** The steps over the floor from cell `from` to every cell that can be reached;
 * a die's numbers do not count. */
function stepsFrom(rows: readonly string[], from: number): Map<number, number> {
  const w = rows[0].length;
  const cells = rows.join("");
  const far = new Map([[from, 0]]);
  for (const [i, steps] of far) {
    const beside = [
      i % w > 0 ? i - 1 : -1,
      i % w < w - 1 ? i + 1 : -1,
      i - w,
      i + w,
    ];
    for (const to of beside) {
      if (to >= 0 && to < cells.length && cells[to] !== "#" && !far.has(to)) {
        far.set(to, steps + 1);
      }
    }
  }
  return far;
}

/** The shortest walk from the start over every mark, whatever the die shows. */
function straightWay({ rows }: RollData): number {
  const cells = [...rows.join("")];
  const marks = cells.flatMap((c, i) => (isMark(c) ? [i] : []));
  const shortest = (from: number, left: readonly number[]): number => {
    if (left.length === 0) return 0;
    const far = stepsFrom(rows, from);
    return Math.min(
      ...left.map(
        (to) =>
          (far.get(to) ?? Number.POSITIVE_INFINITY) +
          shortest(
            to,
            left.filter((other) => other !== to),
          ),
      ),
    );
  };
  return shortest(cells.indexOf("S"), marks);
}

type Study = { rolls: number; marks: number; around: number };

function study(data: RollData): Study | null {
  const way = solution(data);
  if (!way) return null;
  const rolls = way.moves.length;
  return {
    rolls,
    marks: [...data.rows.join("")].filter(isMark).length,
    around: rolls - straightWay(data),
  };
}

const scoreOf = ({ rolls, marks, around }: Study): number =>
  PER_ROLL * rolls + PER_MORE_MARK * (marks - 1) + PER_AROUND * around;

function effortOf(data: unknown): number {
  const found = study(data as RollData);
  if (!found) throw new Error("effortOf: a board without a way");
  return scoreOf(found);
}

/** The rows without the lines of cells left out on the edges. */
function trimmed(rows: readonly string[]): string[] {
  const floor = (line: string) => /[^#]/.test(line);
  const end = rows.length - [...rows].reverse().findIndex(floor);
  const kept = rows.slice(rows.findIndex(floor), end);
  const columns = [...(kept[0] ?? "")].map((_, x) =>
    floor(kept.map((row) => row[x]).join("")),
  );
  const [from, to] = [columns.indexOf(true), columns.lastIndexOf(true) + 1];
  return kept.map((row) => row.slice(from, to));
}

/** A quarter turn to the right moves the die's sides round: the number that was
 * at the west now lies north, and so on. */
const QUARTER: Readonly<Record<string, string>> = {
  "4": "2",
  "2": "3",
  "3": "5",
  "5": "4",
};
/** Left and right swapped: the die's west and east go with them, so a 3 is a 4
 * there. */
const mirrored = (rows: readonly string[]): string[] =>
  rows.map((row) =>
    [...row]
      .reverse()
      .join("")
      .replace(/[34]/g, (c) => (c === "3" ? "4" : "3")),
  );

/** The turns without a mirror image, by the quarters each makes. */
const ROTATIONS = [0, 3, 6, 5] as const;

/** The least text over the four turns of the board and of its mirror image, the
 * marks renamed as the die turns. */
function same(data: unknown): string {
  const rows = trimmed((data as RollData).rows);
  return [rows, mirrored(rows)]
    .flatMap((side) =>
      ROTATIONS.map((turn, quarters) => {
        let text = turnRows(side, turn).join("/");
        for (let n = 0; n < quarters; n++) {
          text = text.replace(/[2-5]/g, (c) => QUARTER[c]);
        }
        return text;
      }),
    )
    .sort()[0];
}

const between = (next: () => number, [least, most]: Range): number =>
  least + Math.floor(next() * (most - least + 1));

/** A random floor with the start and the marks, what the die can't get to left
 * out; null when a mark is cut off. */
function drawn(next: () => number, shape: Shape): RollData | null {
  const w = between(next, shape.side);
  const h = between(next, shape.side);
  const cells = Array<string>(w * h).fill(".");
  const free = () => {
    let i = Math.floor(next() * cells.length);
    while (cells[i] !== ".") i = Math.floor(next() * cells.length);
    return i;
  };
  const start = free();
  cells[start] = "S";
  for (let n = between(next, shape.walls); n > 0; n--) cells[free()] = "#";
  for (let n = between(next, shape.marks); n > 0; n--) {
    cells[free()] = String(between(next, [1, 6]));
  }
  const rows = Array.from({ length: h }, (_, y) =>
    cells.slice(y * w, (y + 1) * w).join(""),
  );
  const floor = stepsFrom(rows, start);
  if (cells.some((c, i) => isMark(c) && !floor.has(i))) return null;
  const reached = cells.map((c, i) => (floor.has(i) ? c : "#"));
  return {
    rows: trimmed(
      rows.map((_, y) => reached.slice(y * w, (y + 1) * w).join("")),
    ),
  };
}

const within = (n: number, [least, most]: Range) => n >= least && n <= most;

/** Boards drawn for an easy one with the wanted number of rolls. */
const EASY_DRAWS = 1_000;

/** One board of a shape, or why it is none. */
function tried(
  next: () => number,
  aim: Ranked,
  shape: Shape,
): ReturnType<Generator["make"]> {
  const data = drawn(next, shape);
  if (!data) return { no: "a mark is cut off" };
  const least = aim === "easy" ? MIN_SIDE : shape.side[0];
  if (data.rows.length < least || data.rows[0].length < least) {
    return { no: "floor too narrow" };
  }
  const found = study(data);
  if (!found) return { no: "no way" };
  if (!within(found.rolls, shape.rolls)) return { no: "rolls off the aim" };
  if (found.around < shape.around) return { no: "the straight way works" };
  if (direct(data) !== (aim === "easy")) {
    return { no: aim === "easy" ? "not easy" : "easy" };
  }
  const effort = scoreOf(found);
  if (!within(effort, EFFORTS[aim])) return { no: "effort off the aim" };
  return {
    data,
    effort,
    facts: {
      columns: data.rows[0].length,
      rows: data.rows.length,
      "cells left out": data.rows.join("").split("#").length - 1,
      marks: found.marks,
      rolls: found.rolls,
      "rolls beyond the straight way": found.around,
    },
  };
}

const roll: Generator = {
  make(next, aim) {
    if (aim !== "easy") return tried(next, aim, SHAPES[aim]);
    // Few boards drawn at random take more than 2 rolls: their number is drawn
    // first, then boards until one has it.
    const rolls = between(next, SHAPES.easy.rolls);
    const shape: Shape = { ...SHAPES.easy, rolls: [rolls, rolls] };
    let made = tried(next, aim, shape);
    for (let n = 1; n < EASY_DRAWS && "no" in made; n++) {
      made = tried(next, aim, shape);
    }
    return made;
  },
  same,
  effortOf,
};

export const maker = (): Generator => ({ ...roll });
