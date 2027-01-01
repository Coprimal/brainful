// Makes boards of Color Pairs: a random path through every cell, cut into a
// piece for each pair, whose two ends are the dots. A board is kept when the
// pieces are the only way to fill it. How hard it is comes from the cells that
// lines go round and from the search that proves it.
import type { Ranked } from "../../src/core/level.ts";
import { direct, type LinkData } from "../../src/core/types/link.ts";
import { search } from "../../src/core/types/link-solve.ts";
import { relabel, shuffler, TURNS, turnRows } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";

type Range = readonly [least: number, most: number];

/** What the boards of an aim are like. */
type Shape = {
  side: number;
  pairs: number;
  /** How many lines go a longer way round than their dots ask for. */
  round: Range;
  /** Whether some step of the search must be tried out. */
  lookAhead: boolean;
};

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  easy: { side: 4, pairs: 4, round: [0, 0], lookAhead: false },
  medium: { side: 5, pairs: 5, round: [1, 2], lookAhead: false },
  hard: { side: 7, pairs: 7, round: [3, 7], lookAhead: true },
};

/** A line of two cells joins two dots side by side: nothing to find. */
const LEAST_CELLS = 3;

/** Moves of an end of the path, for each cell, until it is well mixed. */
const MOVES = 20;

/** Cuts tried on one path: on a large board few of them leave just one answer. */
const CUTS = 50;

const NAMES = [..."ABCDEFGH"];

/** A path through every cell of a side x side board: a snake, mixed by moving
 * its ends (backbite). */
function pathOf(side: number, next: () => number): number[] {
  const path = Array.from({ length: side * side }, (_, i) => {
    const y = Math.floor(i / side);
    return y * side + (y % 2 ? side - 1 - (i % side) : i % side);
  });
  for (let move = 0; move < MOVES * path.length; move++) {
    if (next() < 0.5) path.reverse();
    const x = path[0] % side;
    const y = Math.floor(path[0] / side);
    const near = [
      x > 0 ? path[0] - 1 : -1,
      x < side - 1 ? path[0] + 1 : -1,
      y > 0 ? path[0] - side : -1,
      y < side - 1 ? path[0] + side : -1,
    ].filter((c) => c >= 0 && c !== path[1]);
    const at = path.indexOf(near[Math.floor(next() * near.length)]);
    path.splice(0, at, ...path.slice(0, at).reverse());
  }
  return path;
}

/** The lengths of `pieces` parts of `cells`, each of LEAST_CELLS or more. */
function cutsOf(cells: number, pieces: number, next: () => number): number[] {
  const lengths = Array<number>(pieces).fill(LEAST_CELLS);
  for (let left = cells - pieces * LEAST_CELLS; left > 0; left--) {
    lengths[Math.floor(next() * pieces)]++;
  }
  return lengths;
}

/** The cells that each line takes beyond the shortest way between its dots. */
function detours(data: LinkData, lines: readonly unknown[][]): number[] {
  return data.pairs.map(
    ({ a, b }, i) =>
      lines[i].length - 1 - Math.abs(a.x - b.x) - Math.abs(a.y - b.y),
  );
}

/** What is proven of a board: its one answer, or none. */
function proof(data: LinkData) {
  const { lines, spent, steps } = search(data, 2);
  return {
    steps,
    detour: lines.length === 1 && !spent ? detours(data, lines[0]) : undefined,
  };
}

const total = (numbers: readonly number[]): number =>
  numbers.reduce((sum, n) => sum + n, 0);

/** The cells gone round, and the steps; a log, as a search counts them. */
const effortFrom = (detour: readonly number[], steps: number): number =>
  total(detour) + Math.round(1000 * Math.log10(steps));

/** The least text of the board turned, its pairs named in the order they
 * appear. */
function same(data: unknown): string {
  const { w, h, pairs } = data as LinkData;
  const cells = Array<string>(w * h).fill(".");
  for (const [i, { a, b }] of pairs.entries())
    for (const { x, y } of [a, b]) cells[y * w + x] = NAMES[i];
  const rows = Array.from({ length: h }, (_, y) =>
    cells.slice(y * w, (y + 1) * w).join(""),
  );
  return TURNS.map((turn) => {
    const text = turnRows(rows, turn).join("/");
    const found = [...new Set(text.replace(/[./]/g, ""))];
    return relabel(found, NAMES)(text);
  })
    .sort()
    .at(0) as string;
}

/** One board: the path cut into its pieces, if that fits the aim. */
function cutUp(path: readonly number[], aim: Ranked, next: () => number) {
  const { side, pairs, round, lookAhead } = SHAPES[aim];
  let from = 0;
  const dots = cutsOf(path.length, pairs, next).map((length) => {
    const ends = [path[from], path[from + length - 1]];
    from += length;
    const [a, b] = ends.map((c) => ({ x: c % side, y: Math.floor(c / side) }));
    return { a, b };
  });
  const data: LinkData = { w: side, h: side, pairs: shuffler(next)(dots) };
  const { steps, detour } = proof(data);
  if (!detour) return { no: "not one answer" };
  const longer = detour.filter((cells) => cells > 0).length;
  if (longer < round[0] || longer > round[1]) {
    return { no: "lines gone round" };
  }
  if (steps > 1 !== lookAhead) {
    return { no: lookAhead ? "no look ahead" : "needs a look ahead" };
  }
  if (aim === "easy" && !direct(data)) return { no: "not direct" };
  return {
    data,
    effort: effortFrom(detour, steps),
    facts: {
      side,
      pairs,
      "lines gone round": longer,
      "cells gone round": total(detour),
      steps,
    },
  };
}

const link: Generator = {
  make(next, aim) {
    const path = pathOf(SHAPES[aim].side, next);
    let made = cutUp(path, aim, next);
    for (let cut = 1; cut < CUTS && "no" in made; cut++) {
      made = cutUp(path, aim, next);
    }
    return made;
  },
  same,
  effortOf(data) {
    const { steps, detour } = proof(data as LinkData);
    return effortFrom(detour ?? [], steps);
  },
};

export const maker = (): Generator => ({ ...link });
