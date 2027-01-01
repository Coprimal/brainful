// Makes boards of Sudoku 6x6: a full grid, and digits taken away for as long as
// the steps of the aim still fill it again. So no board needs a guess; how hard
// it is comes from the steps it takes.
import { canonical } from "../../src/core/canonical.ts";
import type { Ranked } from "../../src/core/level.ts";
import {
  direct,
  exam,
  type Sudoku6Data,
  unique,
} from "../../src/core/types/sudoku6.ts";
import { boxOf, EMPTY, SIZE } from "../../src/core/types/sudoku6-sim.ts";
import {
  type Kind,
  ladder,
  type Step,
} from "../../src/core/types/sudoku6-solve.ts";
import {
  relabel,
  type Shuffled,
  shuffler,
  TURNS,
} from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";

/** What the boards of an aim are like. */
type Shape = {
  givens: readonly [least: number, most: number];
  /** The steps that must fill the board are of the kinds up to this one. */
  upTo: Kind;
  /** The least number of steps of kind 3 or 4. */
  scans: number;
};

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  easy: { givens: [20, 24], upTo: 2, scans: 0 },
  medium: { givens: [14, 17], upTo: 3, scans: 1 },
  hard: { givens: [9, 12], upTo: 4, scans: 3 },
};

/** What a step of each kind adds to `technique` where it alone is open. */
const WEIGHTS: Readonly<Record<Kind, number>> = { 1: 1, 2: 2, 3: 4, 4: 6 };

/**
 * An empty cell counts more than all of the technique, which only orders the
 * boards with as many givens: the owner judges a level by its look, and at gate
 * 1 (2026-12-29) refused levels that looked like another band than their own.
 */
const PER_EMPTY = 100;
const MOST_TECHNIQUE = PER_EMPTY - 1;
/** `technique` goes up to a few hundred: this brings it below PER_EMPTY. */
const TECHNIQUE_UNIT = 5;

const DIGITS = [..."123456"];
const CELLS = [...Array(SIZE * SIZE).keys()];

/** Whether two cells share a row, a column or a box. */
function sees(i: number, j: number): boolean {
  const [r, c] = [Math.floor(i / SIZE), i % SIZE];
  const [y, x] = [Math.floor(j / SIZE), j % SIZE];
  return r === y || c === x || boxOf(r, c) === boxOf(y, x);
}

/** The cells so far, row by row, filled up to a full grid; null when none is. */
function filled(cells: string, shuffled: Shuffled): string | null {
  const i = cells.length;
  if (i === CELLS.length) return cells;
  for (const n of shuffled(DIGITS)) {
    if ([...cells].some((d, j) => d === n && sees(i, j))) continue;
    const full = filled(cells + n, shuffled);
    if (full) return full;
  }
  return null;
}

const dataOf = (cells: string): Sudoku6Data => ({
  givens: Array.from({ length: SIZE }, (_, r) =>
    cells.slice(r * SIZE, (r + 1) * SIZE),
  ),
});

/**
 * The one of a board's variants that stands for all of them: each turned, its
 * digits renamed in the order they appear, and the least text.
 */
function standard(data: unknown): Sudoku6Data {
  const texts = (exam.turns?.(data) ?? TURNS).map((turn) => {
    const asIs: Shuffled = (list) => [...list];
    const { givens } = exam.vary(data, turn, asIs) as Sudoku6Data;
    const cells = givens.join("");
    const found = [...new Set(cells.replaceAll(EMPTY, ""))];
    return relabel(found, DIGITS)(cells);
  });
  return dataOf(texts.sort((a, b) => (a < b ? -1 : 1))[0]);
}

/** Few open steps and steps of a harder kind both raise it. */
const techniqueOf = (steps: readonly Step[]): number =>
  Math.round(
    10 * steps.reduce((sum, { kind, open }) => sum + WEIGHTS[kind] / open, 0),
  );

const effortOf = (empty: number, technique: number): number =>
  PER_EMPTY * empty +
  Math.min(MOST_TECHNIQUE, Math.round(technique / TECHNIQUE_UNIT));

const sudoku6: Generator = {
  make(next, aim) {
    const { givens, upTo, scans } = SHAPES[aim];
    const shuffled = shuffler(next);
    let cells = filled("", shuffled) ?? "";
    const [least, most] = givens;
    const target = least + Math.floor(next() * (most - least + 1));
    let left = cells.length;
    for (const i of shuffled(CELLS)) {
      if (left === target) break;
      const fewer = cells.slice(0, i) + EMPTY + cells.slice(i + 1);
      if (!ladder(dataOf(fewer), upTo).finished) continue;
      cells = fewer;
      left--;
    }
    if (left > target) return { no: "stuck above target" };
    const data = dataOf(cells);
    // The list of steps hangs on how the board lies, so all that is counted is
    // counted on the board as it is given out.
    const { finished, steps } = ladder(data, upTo);
    if (!finished || unique(data) !== "unique") return { no: "unfair" };
    const third = steps.filter(({ kind }) => kind === 3).length;
    const late = steps.filter(({ kind }) => kind >= 3).length;
    if (late < scans) return { no: "too plain" };
    if (aim === "easy" && !direct(data)) return { no: "not direct" };
    const technique = techniqueOf(steps);
    return {
      data,
      effort: effortOf(CELLS.length - left, technique),
      facts: {
        givens: left,
        technique,
        "steps of kind 3": third,
        "steps of kind 3 or 4": late,
      },
    };
  },
  same: (data) => canonical(standard(data)),
};

export const maker = (): Generator => ({ ...sudoku6 });
