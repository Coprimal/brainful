// Makes boards of Loop: a random loop round a patch of cells, the numbers that
// go with it, and numbers taken away for as long as it stays the only loop. How
// hard a board is comes from its size and from the guesses its search takes.
import type { Ranked } from "../../src/core/level.ts";
import { direct, type FenceData } from "../../src/core/types/fence.ts";
import {
  type Board,
  linesOf,
  loopFrom,
  parseRows,
} from "../../src/core/types/fence-sim.ts";
import { BUDGET, search } from "../../src/core/types/fence-solve.ts";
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
  side: number;
  /** The share of the cells inside the loop. */
  patch: Range;
  /** How many numbers stay. */
  numbers: Range;
  /** The effort, so that no two aims overlap. */
  effort: Range;
};

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  easy: { side: 5, patch: [0.3, 0.6], numbers: [16, 18], effort: [0, 99] },
  medium: {
    side: 7,
    patch: [0.35, 0.65],
    numbers: [23, 26],
    effort: [300, 999],
  },
  hard: {
    side: 8,
    patch: [0.35, 0.65],
    numbers: [24, 31],
    effort: [1000, 9999],
  },
};

/** The least number of 0s on an easy board. */
const EASY_ZEROS = 2;

/** The most of the numbers shown that are 0, about a third: more, and parts of
 * the board look empty. */
const MOST_ZEROS = 0.35;

/** The most guesses of a hard board, about three times what f-h01 takes: with
 * many more it is trial and error. */
const MOST_GUESSES = 100;

/** The side of the smallest block of cells off the loop that is not allowed. */
const EMPTY = 3;

const emptyRows = (side: number): string[] =>
  Array<string>(side).fill(".".repeat(side));

/** The sides between the cells of `inside` and the rest. */
function borderOf(board: Board, inside: readonly boolean[]): boolean[] {
  const on = board.ends.map(() => false);
  for (const [i, sides] of board.around.entries())
    if (inside[i]) for (const e of sides) on[e] = !on[e];
  return on;
}

/** Whether the border is one loop that never touches itself. */
function oneLoop(board: Board, inside: readonly boolean[]): boolean {
  const on = borderOf(board, inside);
  const loop = loopFrom(board, on, on.indexOf(true));
  return loop?.length === on.filter(Boolean).length;
}

/** A patch of about `size` cells, grown one cell at a time. */
function patchOf(
  board: Board,
  size: number,
  next: () => number,
  shuffled: Shuffled,
): boolean[] {
  const inside = board.clues.map(() => false);
  inside[Math.floor(next() * inside.length)] = true;
  const cells = [...inside.keys()];
  for (let has = 1; has < size; has++) {
    const beside = (i: number) =>
      (i >= board.w && inside[i - board.w]) ||
      inside[i + board.w] ||
      (i % board.w > 0 && inside[i - 1]) ||
      (i % board.w < board.w - 1 && inside[i + 1]);
    const added = shuffled(cells.filter((i) => !inside[i] && beside(i))).find(
      (i) =>
        oneLoop(
          board,
          inside.map((was, j) => was || j === i),
        ),
    );
    if (added === undefined) break;
    inside[added] = true;
  }
  return inside;
}

/** Whether the patch, and so the loop round it, reaches all four sides. */
function reachesAll(inside: readonly boolean[], side: number): boolean {
  const some = (at: (i: number) => boolean) =>
    inside.some((is, i) => is && at(i));
  return (
    some((i) => i < side) &&
    some((i) => i >= side * (side - 1)) &&
    some((i) => i % side === 0) &&
    some((i) => i % side === side - 1)
  );
}

/** Whether a block of EMPTY x EMPTY cells has no side on the loop: it would
 * look empty, as no hand-made board does. */
function emptyBlock(board: Board, on: readonly boolean[]): boolean {
  const off = board.around.map((sides) => sides.every((e) => !on[e]));
  const side = [...Array(EMPTY).keys()];
  return off.some(
    (_, i) =>
      (i % board.w) + EMPTY <= board.w &&
      side.every((y) => side.every((x) => off[i + y * board.w + x])),
  );
}

const dataOf = (cells: readonly string[], side: number): FenceData => ({
  rows: Array.from({ length: side }, (_, y) =>
    cells.slice(y * side, (y + 1) * side).join(""),
  ),
});

/** The search for a second loop: whether there is one, and what it took. */
const proof = (data: FenceData) =>
  search(parseRows(data.rows) as Board, 2, BUDGET);

const alone = ({ found, spent }: ReturnType<typeof proof>) =>
  found.length === 1 && !spent;

/** The sides on the loop, and the guesses; a log, as a search counts them. */
function effortOf(data: unknown): number {
  const { found, guesses } = proof(data as FenceData);
  const lines = found[0]?.filter(Boolean).length ?? 0;
  return lines + Math.round(1000 * Math.log10(1 + guesses));
}

const fence: Generator = {
  make(next, aim) {
    const { side, patch, numbers, effort: window } = SHAPES[aim];
    const shuffled = shuffler(next);
    const board = parseRows(emptyRows(side)) as Board;
    const between = ([least, most]: Range) => least + next() * (most - least);
    const inside = patchOf(
      board,
      Math.round(side * side * between(patch)),
      next,
      shuffled,
    );
    if (!reachesAll(inside, side)) return { no: "loop misses a side" };
    const on = borderOf(board, inside);
    if (emptyBlock(board, on)) return { no: "an empty block" };
    let cells = board.around.map((sides) => String(linesOf(on, sides)));
    const [least, most] = numbers;
    const target = least + Math.floor(next() * (most - least + 1));
    let left = cells.length;
    let guesses = 0;
    for (const i of shuffled([...cells.keys()])) {
      if (left === target) break;
      const fewer = cells.map((c, j) => (j === i ? "." : c));
      const data = dataOf(fewer, side);
      const result = proof(data);
      if (!alone(result)) continue;
      // Hard: only a number whose loss does not make the search shorter.
      if (aim === "hard" && result.guesses < guesses) continue;
      if (aim === "easy" && !direct(data)) continue;
      cells = fewer;
      guesses = result.guesses;
      left--;
    }
    if (left > most) return { no: "too many numbers left" };
    const data = dataOf(cells, side);
    const final = proof(data);
    if (!alone(final)) return { no: "not one loop" };
    const zeros = cells.filter((c) => c === "0").length;
    if (aim === "easy" && zeros < EASY_ZEROS) return { no: "too few zeros" };
    if (zeros > MOST_ZEROS * left) return { no: "too many zeros" };
    if (direct(data) !== (aim === "easy")) {
      return { no: aim === "easy" ? "not direct" : "no guess needed" };
    }
    if (aim === "hard" && final.guesses > MOST_GUESSES) {
      return { no: "too many guesses" };
    }
    const effort = effortOf(data);
    if (effort < window[0] || effort > window[1]) {
      return { no: "outside its effort" };
    }
    return {
      data,
      effort,
      facts: {
        side,
        numbers: left,
        zeros,
        lines: on.filter(Boolean).length,
        guesses: final.guesses,
      },
    };
  },
  same: (data) =>
    TURNS.map((turn) => turnRows((data as FenceData).rows, turn).join("/"))
      .sort()
      .at(0) as string,
  effortOf,
};

export const maker = (): Generator => ({ ...fence });
