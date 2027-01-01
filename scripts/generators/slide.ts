// Makes boards of Sliding Tiles by moving back from the goal, so that each can
// be solved. The easy ones are few: they are listed once and picked from. How
// hard a board is comes from the way that solves it.
import { canonical } from "../../src/core/canonical.ts";
import type { Ranked } from "../../src/core/level.ts";
import {
  direct,
  exam,
  type SlideData,
  solution,
} from "../../src/core/types/slide.ts";
import {
  type Board,
  boardOf,
  nextTo,
  slide as slid,
} from "../../src/core/types/slide-sim.ts";
import { NEAR } from "../../src/core/types/slide-solve.ts";
import type { Generator } from "../level-generator.ts";

type Range = readonly [least: number, most: number];
type Size = readonly [rows: number, columns: number];

/** What the boards of an aim that are not listed are like. */
type Shape = {
  sizes: readonly Size[];
  /** Moves back from the goal; the way there can be shorter. */
  walk: Range;
  /** The least moves of the solution. */
  moves: number;
  /** The most moves of it that do not bring their tile home. */
  notHome: number;
};

const SIZES: readonly Size[] = [
  [3, 3],
  [3, 2],
  [4, 3],
  [4, 4],
];

const SHAPES: Readonly<Record<Exclude<Ranked, "easy">, Shape>> = {
  medium: { sizes: SIZES, walk: [6, 8], moves: 6, notHome: 2 },
  hard: {
    sizes: [[3, 3]],
    // Long enough to mix 4x4 well (SUPER_HARD); both an odd and an even number,
    // since each reaches only half of the boards.
    walk: [1000, 1001],
    // `solution` is the shortest way up to NEAR moves: so there is none.
    moves: NEAR + 1,
    notHome: Number.POSITIVE_INFINITY,
  },
};

/** As the hard ones, on the boards that take tens of minutes. */
const SUPER_HARD: Shape = {
  ...SHAPES.hard,
  sizes: [
    [4, 3],
    [4, 4],
  ],
};

/** How many moves the gap goes back from the goal on an easy board. */
const EASY_WALK: Range = [2, 5];

/** What a move that does not bring its tile home adds to the effort. */
const PER_NOT_HOME = 3;

const goalOf = ([rows, columns]: Size): Board =>
  Array.from({ length: rows * columns }, (_, i) => (i + 1) % (rows * columns));

const dataOf = (board: Board, [rows, columns]: Size): SlideData => ({
  rows: Array.from({ length: rows }, (_, y) =>
    board.slice(y * columns, (y + 1) * columns),
  ),
});

/** The tiles that can slide into the gap. */
const movable = (board: Board, w: number): number[] => {
  const gap = board.indexOf(0);
  return board.filter((_, i) => nextTo(w, i, gap));
};

/** The lesser text of the board and of the same one with its axes swapped. */
function same(data: unknown): string {
  const swapped = exam.vary(data, 1, (list) => [...list]);
  const texts = [data, swapped].map(canonical);
  return texts.sort((a, b) => (a < b ? -1 : 1))[0];
}

/** The boards after each walk of the gap that enters no cell twice. */
function walks(board: Board, w: number, been: readonly number[]): Board[] {
  const [least, most] = EASY_WALK;
  const steps = been.length;
  const longer =
    steps === most
      ? []
      : movable(board, w)
          .filter((tile) => !been.includes(board.indexOf(tile)))
          .flatMap((tile) =>
            walks(slid(board, w, tile) ?? board, w, [
              ...been,
              board.indexOf(0),
            ]),
          );
  return steps < least ? longer : [board, ...longer];
}

/** Every easy board once; the same for all batches. */
const EASY: readonly SlideData[] = [
  ...new Map(
    SIZES.flatMap((size) =>
      walks(goalOf(size), size[1], []).map((board) => dataOf(board, size)),
    )
      .filter(direct)
      .map((data) => [same(data), data]),
  ).values(),
];

const pick = <T>(next: () => number, list: readonly T[]): T =>
  list[Math.floor(next() * list.length)];

/** The board after random moves from the goal, none of them taken back. */
function mixed(next: () => number, { sizes, walk }: Shape): SlideData {
  const size = pick(next, sizes);
  const [least, most] = walk;
  let board = goalOf(size);
  let last = 0;
  for (let n = least + Math.floor(next() * (most - least + 1)); n > 0; n--) {
    const tiles = movable(board, size[1]).filter((tile) => tile !== last);
    last = pick(next, tiles);
    board = slid(board, size[1], last) ?? board;
  }
  return dataOf(board, size);
}

/** How many of the moves leave their tile on a cell that is not its own. */
function notHomeOf(data: SlideData, moves: readonly number[]): number {
  let board = boardOf(data);
  let count = 0;
  for (const tile of moves) {
    if (board.indexOf(0) !== tile - 1) count++;
    board = slid(board, data.rows[0].length, tile) ?? board;
  }
  return count;
}

/** The board with its effort, or why it is not of the shape. */
function rated(
  data: SlideData,
  shape: Shape | null,
): ReturnType<Generator["make"]> {
  const way = solution(data);
  if (!way) return { no: "no way" };
  const moves = way.moves.length;
  const notHome = notHomeOf(data, way.moves);
  if (shape && moves < shape.moves) return { no: "too short" };
  if (shape && notHome > shape.notHome) return { no: "too roundabout" };
  return {
    data,
    effort: moves + PER_NOT_HOME * notHome,
    facts: {
      cells: boardOf(data).length,
      moves,
      "moves not home": notHome,
    },
  };
}

const slide: Generator = {
  make(next, aim) {
    const shape = aim === "easy" ? null : SHAPES[aim];
    return rated(shape ? mixed(next, shape) : pick(next, EASY), shape);
  },
  superhard: (next) => rated(mixed(next, SUPER_HARD), SUPER_HARD),
  same,
  pool: () => ({ "easy pool": EASY.length }),
};

export const maker = (): Generator => ({ ...slide });
