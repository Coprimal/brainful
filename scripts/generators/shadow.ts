// Makes boards of Shadows: the two outlines are drawn first, then a floor on
// which both can be cast.
import { canonical } from "../../src/core/canonical.ts";
import type { Ranked } from "../../src/core/level.ts";
import { direct, type ShadowData } from "../../src/core/types/shadow.ts";
import {
  type Board,
  count,
  parseBoard,
  startOf,
} from "../../src/core/types/shadow-sim.ts";
import { fewest } from "../../src/core/types/shadow-solve.ts";
import { shuffler, TURNS, type Turn, turnRows } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";

type Range = readonly [least: number, most: number];

/** What the boards of an aim are like. */
type Shape = {
  side: Range;
  /** The lowest and the highest effort, so that the aims stay apart. */
  effort: Range;
};

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  easy: { side: [3, 4], effort: [0, 499] },
  medium: { side: [3, 4], effort: [500, 1_450] },
  hard: { side: [5, 5], effort: [1_500, 9_999] },
};

/** The most cubes that an easy board asks for. */
const EASY_CUBES = 6;
/** The most boards with the same two walls: a 3 by 3 floor has few. */
const SAME_WALLS = 3;

/** What the lines that want a height make of it. */
type Height = {
  v: number;
  /** The columns and the rows that want it. */
  columns: number[];
  rows: number[];
};

const heightsWanted = ({ top, front, side }: Board): Height[] =>
  Array.from({ length: top - 1 }, (_, i) => {
    const v = i + 2;
    const of = (line: number[]) => line.flatMap((h, k) => (h === v ? k : []));
    return { v, columns: of(front), rows: of(side) };
  }).filter(({ columns, rows }) => columns.length + rows.length > 0);

/**
 * How the columns and the rows that want a height can be paired: every line of
 * the longer side with one of the shorter, none of those left over. `works`:
 * the pairings in which every pair has a cell on the floor.
 */
function pairings(board: Board, { columns, rows }: Height) {
  const across = columns.length >= rows.length;
  const [long, short] = across ? [columns, rows] : [rows, columns];
  if (short.length === 0) return { all: 1, works: 1 };
  let all = 0;
  let works = 0;
  const go = (k: number, used: number[], marked: boolean) => {
    if (k === long.length) {
      if (new Set(used).size < short.length) return;
      all++;
      if (marked) works++;
      return;
    }
    for (const other of short) {
      const [x, y] = across ? [long[k], other] : [other, long[k]];
      go(k + 1, [...used, other], marked && board.marked[y * board.n + x]);
    }
  };
  go(0, [], true);
  // The floor may leave none: then the towers stand apart, at more cubes.
  return { all, works: Math.max(1, works) };
}

const cubesOf = (board: Board): number => fewest(board) - count(startOf(board));

/** Heights that two lines of one wall want, or more. */
const shared = (wanted: readonly Height[]): number =>
  wanted.filter((h) => h.columns.length > 1 || h.rows.length > 1).length;

const oneWall = (wanted: readonly Height[]): number =>
  wanted.filter((h) => h.columns.length === 0 || h.rows.length === 0).length;

function ratioOf(board: Board, wanted: readonly Height[]): number {
  return wanted.reduce((ratio, height) => {
    const { all, works } = pairings(board, height);
    return (ratio * all) / works;
  }, 1);
}

function effortOf(data: unknown): number {
  const board = parseBoard(data) as Board;
  const wanted = heightsWanted(board);
  return (
    50 * cubesOf(board) +
    400 * shared(wanted) +
    Math.round(100 * Math.log2(ratioOf(board, wanted)))
  );
}

/** The front and side wall after a turn of the board. */
function turnedWalls({ front, side }: ShadowData, turn: Turn) {
  // A turn by a quarter swaps the walls; a flip reads one backwards.
  const [a, b] = turn & 1 ? [side, front] : [front, side];
  return {
    front: turn & 2 ? [...a].reverse() : a,
    side: turn & 4 ? [...b].reverse() : b,
  };
}

/** The two walls as the least of the 8 turns of the board. */
const wallsOf = (data: ShadowData): string =>
  TURNS.map((turn) => canonical(turnedWalls(data, turn))).sort()[0];

export function maker(): Generator {
  /** The walls of all boards given out -> how often. */
  const used = new Map<string, number>();
  const tally = (walls: string) => used.set(walls, (used.get(walls) ?? 0) + 1);
  return {
    make(next, aim) {
      const shape = SHAPES[aim];
      const draw = (least: number, most: number) =>
        least + Math.floor(next() * (most - least + 1));
      const shuffled = shuffler(next);
      const n = draw(...shape.side);
      const top = Math.min(n, 4);
      const all = Array.from({ length: n }, (_, i) => i);
      const density = 0.4 + next() * 0.45;
      const marked = Array.from({ length: n * n }, () => next() < density);
      let front: number[];
      let side: number[];
      if (aim === "easy") {
        // Each height above 1: one column, one row and a cell where they meet.
        const heights = shuffled(all.slice(1, top).map((i) => i + 1)).slice(
          0,
          draw(1, top - 1),
        );
        front = all.map(() => 1);
        side = all.map(() => 1);
        const xs = shuffled(all);
        const ys = shuffled(all);
        for (const [i, v] of heights.entries()) {
          front[xs[i]] = v;
          side[ys[i]] = v;
          marked[ys[i] * n + xs[i]] = true;
        }
      } else {
        // The highest height stands more often, as it must on both walls.
        const height = () => (next() < 0.35 ? top : draw(1, top));
        front = all.map(height);
        side = all.map(height);
      }
      const plan = all.map((y) =>
        all.map((x) => (marked[y * n + x] ? "#" : ".")).join(""),
      );
      const data: ShadowData = { plan, front, side };
      const board = parseBoard(data);
      if (!board) return { no: "no level" };
      const wanted = heightsWanted(board);
      const cubes = cubesOf(board);
      const ratio = ratioOf(board, wanted);
      if (aim === "easy") {
        if (!direct(data)) return { no: "not direct" };
        if (cubes > EASY_CUBES) return { no: "too many cubes" };
      }
      if (aim === "medium") {
        const two = wanted.filter(
          (h) => h.columns.length === 2 && h.rows.length === 2,
        );
        if (two.length === 0) return { no: "nothing to pair" };
        // On the larger floor a wrong pair costs a cube.
        if (n === 4 && two.every((h) => pairings(board, h).works === 2)) {
          return { no: "every pair works" };
        }
      }
      if (aim === "hard") {
        if (oneWall(wanted) !== 2) return { no: "heights on one wall" };
        if (ratio < 6 || ratio > 12) return { no: "share of pairings" };
      }
      // A pairing that the floor does not allow would cost more cubes.
      const least = wanted.reduce(
        (sum, h) => sum + (h.v - 1) * Math.max(h.columns.length, h.rows.length),
        0,
      );
      if (aim !== "easy" && cubes > least) return { no: "no pairing works" };
      const effort = effortOf(data);
      const [low, high] = shape.effort;
      if (effort < low || effort > high) return { no: "effort out of range" };
      const walls = wallsOf(data);
      if ((used.get(walls) ?? 0) >= SAME_WALLS) {
        return { no: "walls used often" };
      }
      tally(walls);
      return {
        data,
        effort,
        facts: {
          side: n,
          "cubes to add": cubes,
          "greatest height": Math.max(...front, ...side),
          "heights that two lines of a wall want": shared(wanted),
          "heights on one wall only": oneWall(wanted),
          "pairings for each that works": Math.round(ratio),
        },
      };
    },
    same(data) {
      const board = data as ShadowData;
      const texts = TURNS.map((turn) =>
        canonical({
          plan: turnRows(board.plan, turn),
          ...turnedWalls(board, turn),
        }),
      );
      return texts.sort()[0];
    },
    known(data) {
      tally(wallsOf(data as ShadowData));
    },
    effortOf,
  };
}
