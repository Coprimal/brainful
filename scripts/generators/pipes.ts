// Makes boards of Pipes: a random tree of pipes that reaches every tile from
// the source, each tile then turned. A board is kept when it has one solution:
// on easy and medium the tiles settle one another, on hard a turn must be tried.
import { canonical } from "../../src/core/canonical.ts";
import type { Ranked } from "../../src/core/level.ts";
import { exam, type PipesData, unique } from "../../src/core/types/pipes.ts";
import {
  beside,
  rowsOf,
  SIDES,
  turned,
} from "../../src/core/types/pipes-sim.ts";
import { work } from "../../src/core/types/pipes-solve.ts";
import { shuffler, TURNS } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";

type Range = readonly [least: number, most: number];

type Shape = {
  size: number;
  /** The calls that the search for the solution may take. */
  calls: Range;
  /** The most crosses, which no turn changes. */
  crosses: number;
  /** The window of the aim, so that no band reaches into the next one. */
  effort: Range;
};

// The hand-made easy level is 85 and the medium one 209.
const SHAPES: Readonly<Record<Ranked, Shape>> = {
  easy: { size: 5, calls: [1, 1], crosses: 2, effort: [0, 130] },
  medium: { size: 7, calls: [1, 1], crosses: 4, effort: [150, 400] },
  hard: { size: 9, calls: [2, 60], crosses: 6, effort: [500, 9999] },
};

/** The open sides of each tile of a tree over a square board. */
function tree(next: () => number, size: number, source: number): number[] {
  const tiles = new Array<number>(size * size).fill(0);
  const reached = new Set([source]);
  /** The sides of reached tiles that lead to a tile. */
  const edges: [from: number, side: number][] = [];
  const add = (from: number) => {
    for (const k of SIDES) {
      if (beside(size, size, from, k) >= 0) edges.push([from, k]);
    }
  };
  add(source);
  while (reached.size < tiles.length) {
    const [[from, k]] = edges.splice(Math.floor(next() * edges.length), 1);
    const to = beside(size, size, from, k);
    if (reached.has(to)) continue;
    tiles[from] |= 1 << k;
    tiles[to] |= 1 << ((k + 2) % 4);
    reached.add(to);
    add(to);
  }
  return tiles;
}

/** A row of tiles, each as the least of its turns. */
const shapes = (row: string): string =>
  [...row]
    .map((tile) =>
      Math.min(
        ...SIDES.map((n) => turned(Number.parseInt(tile, 16), n)),
      ).toString(16),
    )
    .join("");

const effortOf = (data: unknown): number => {
  const d = data as PipesData;
  const { rounds, calls } = work(d);
  const tiles = d.rows.join("").length;
  return tiles + 20 * rounds + Math.round(1000 * Math.log10(calls));
};

const pipes: Generator = {
  make(next, aim) {
    const {
      size,
      calls: [least, most],
      crosses: mostCrosses,
      effort: [low, high],
    } = SHAPES[aim];
    const source = Math.floor(next() * size * size);
    const solved = tree(next, size, source);
    const crosses = solved.filter((tile) => tile === 15).length;
    if (crosses > mostCrosses) return { no: "too many crosses" };
    const start = solved.map((tile) => turned(tile, Math.floor(next() * 4)));
    // A board that is mostly right from the start has little to do.
    const wrong = start.filter((tile, i) => tile !== solved[i]).length;
    if (2 * wrong < start.length) return { no: "too little to turn" };
    const data: PipesData = {
      rows: rowsOf(size, start),
      source: { x: source % size, y: Math.floor(source / size) },
    };
    if (unique(data) !== "unique") return { no: "not unique" };
    const { rounds, calls } = work(data);
    if (calls < least) return { no: "no guess needed" };
    if (calls > most) return { no: "too many guesses" };
    const effort = effortOf(data);
    if (effort < low || effort > high) return { no: "outside the window" };
    return {
      data,
      effort,
      facts: { size, crosses, "tiles to turn": wrong, rounds, calls },
    };
  },
  // How a tile lies at the start is no part of the puzzle: each counts as the
  // least of its turns. The one shuffle a turn of this type takes does nothing.
  same: (data) =>
    TURNS.map((turn) => {
      const { rows, source } = exam.vary(
        data,
        turn,
        shuffler(() => 0),
      ) as PipesData;
      return canonical({ rows: rows.map(shapes), source });
    }).sort()[0],
  effortOf,
};

export const maker = (): Generator => ({ ...pipes });
