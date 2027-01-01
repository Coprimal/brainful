// Makes boards of Pixel: a picture of a few blobs and lines, and its clues. A
// board is kept when the picture is the only one that fits them: on easy and
// medium the lines alone fill it, on hard one tried cell may be needed.
import type { Ranked } from "../../src/core/level.ts";
import {
  byLines,
  exam,
  type NonogramData,
  unique,
} from "../../src/core/types/nonogram.ts";
import { EMPTY, FILLED, runs } from "../../src/core/types/nonogram-sim.ts";
import { solve } from "../../src/core/types/nonogram-solve.ts";
import { lookOf, shuffler, TURNS, turnRows } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";

type Range = readonly [least: number, most: number];

type Shape = {
  /** The width and the height, each by itself. */
  side: Range;
  /** The rows and columns with nothing in them that a board may have. */
  blank: number;
  /** The fewest passes over all lines, and the most cells they leave open. */
  passes: number;
  open: number;
  /** The window of the aim, so that no band reaches into the next one. */
  effort: Range;
};

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  easy: {
    side: [4, 5],
    blank: 0,
    passes: 1,
    open: 0,
    effort: [0, 110],
  },
  medium: {
    side: [8, 10],
    blank: 1,
    passes: 2,
    open: 0,
    effort: [140, 262],
  },
  hard: {
    side: [12, 15],
    blank: 1,
    passes: 4,
    open: 24,
    effort: [265, 9999],
  },
};

/** The share of the cells that a picture fills at least, and may at most. */
const FILL: Range = [0.4, 0.68];
const MOST_PARTS = 40;
/** No blank rectangle is larger than this share of the board. */
const MOST_BLANK = 0.25;
/** Two boards of one size differ in this many cells at least, however turned. */
const APART = 3;
/** The most rows and columns that are filled from end to end. */
const FULL_LINES = 3;

const between = (next: () => number, [least, most]: Range): number =>
  least + Math.floor(next() * (most - least + 1));

/**
 * Blobs (box, diamond, oval) and straight lines, one after the other until the
 * picture is `fill` full; some rub cells out. Every second one starts in a row
 * or a column that is still empty, so that the whole board takes part.
 */
function picture(
  next: () => number,
  w: number,
  h: number,
  fill: number,
): boolean[][] {
  const grid = Array.from({ length: h }, () =>
    new Array<boolean>(w).fill(false),
  );
  const reach = Math.max(1, Math.round(Math.min(w, h) / 5));
  const emptyOf = (filled: readonly boolean[]) =>
    filled.flatMap((on, i) => (on ? [] : [i]));
  const any = (list: readonly number[], size: number) =>
    list.length > 0 && next() < 0.5
      ? list[Math.floor(next() * list.length)]
      : Math.floor(next() * size);
  let count = 0;
  for (let part = 0; part < MOST_PARTS && count < fill * w * h; part++) {
    const kind = Math.floor(next() * 5);
    const ink = part < 2 || next() < 0.85;
    const rows = grid.map((row) => row.includes(true));
    const cols = grid[0].map((_, x) => grid.some((row) => row[x]));
    const cx = any(emptyOf(cols), w);
    const cy = any(emptyOf(rows), h);
    const rx = between(next, [1, reach]);
    const ry = between(next, [1, reach]);
    // A line runs to one side, down, or down to one side.
    const [dx, dy] = [
      [1, 0],
      [0, 1],
      [1, 1],
      [-1, 1],
    ][Math.floor(next() * 4)];
    const length = between(next, [2, Math.max(w, h) >> 1]);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const [u, v] = [Math.abs(x - cx) / rx, Math.abs(y - cy) / ry];
        const t = dy ? (y - cy) / dy : (x - cx) / dx;
        const line =
          t >= 0 && t < length && x === cx + t * dx && y === cy + t * dy;
        const inside = [
          Math.max(u, v) <= 1,
          u + v <= 1,
          u * u + v * v <= 1.3,
          line,
          line,
        ][kind];
        if (inside) grid[y][x] = ink;
      }
    count = grid.flat().filter(Boolean).length;
  }
  return grid;
}

const cluesOf = (grid: readonly boolean[][]): NonogramData => {
  const [w, h] = [grid[0].length, grid.length];
  return {
    w,
    h,
    rows: grid.map((row) => runs(row)),
    cols: Array.from({ length: w }, (_, x) => runs(grid.map((row) => row[x]))),
  };
};

/** The cells of the largest rectangle with nothing in it. */
function blankArea(grid: readonly boolean[][]): number {
  const [w, h] = [grid[0].length, grid.length];
  let most = 0;
  for (let top = 0; top < h; top++) {
    const free = new Array<boolean>(w).fill(true);
    for (let y = top; y < h; y++) {
      let run = 0;
      for (let x = 0; x < w; x++) {
        free[x] &&= !grid[y][x];
        run = free[x] ? run + 1 : 0;
        most = Math.max(most, run * (y - top + 1));
      }
    }
  }
  return most;
}

/** Whether two pictures, row by row, differ in fewer than `APART` cells. */
function alike(a: string, b: string): boolean {
  let differ = 0;
  for (let i = 0; i < a.length && differ < APART; i++) {
    if (a[i] !== b[i]) differ++;
  }
  return differ < APART;
}

const rowsOf = (grid: readonly boolean[][]): string[] =>
  grid.map((row) => row.map((on) => (on ? FILLED : EMPTY)).join(""));

/** Whether a line's clue alone fills all of it, cell by cell. */
const settled = (clue: readonly number[], length: number): boolean =>
  clue.reduce((sum, run) => sum + run + 1, -1) === length;

/**
 * Whether one tried cell finishes a board that the lines leave open: one of its
 * two values clashes, and with the other the lines fill everything.
 */
const oneTryEnds = (data: NonogramData): boolean =>
  Array.from({ length: data.w * data.h }, (_, cell) => cell).some((cell) =>
    [true, false].some((filled) => {
      if (!byLines(data, { cell, filled }).clash) return false;
      const other = byLines(data, { cell, filled: !filled });
      return other.open === 0 && !other.clash;
    }),
  );

const effortOf = (data: unknown): number => {
  const d = data as NonogramData;
  const { passes, open } = byLines(d);
  return d.w * d.h + 20 * passes + 10 * open;
};

export const maker = (): Generator => {
  /** Size -> every picture taken so far. */
  const taken = new Map<string, string[]>();
  const sizeOf = (rows: readonly string[]) =>
    `${rows[0].length}x${rows.length}`;
  const isNew = (rows: readonly string[]): boolean =>
    TURNS.every((turn) => {
      const turned = turnRows(rows, turn);
      const text = turned.join("");
      return !taken.get(sizeOf(turned))?.some((other) => alike(text, other));
    });
  const take = (rows: readonly string[]) => {
    const others = taken.get(sizeOf(rows)) ?? [];
    taken.set(sizeOf(rows), [...others, rows.join("")]);
  };

  const make: Generator["make"] = (next, aim) => {
    const shape = SHAPES[aim];
    const { side, blank, effort: window } = shape;
    const [w, h] = [between(next, side), between(next, side)];
    const fill = FILL[0] + next() * (FILL[1] - FILL[0] - 0.08);
    const grid = picture(next, w, h, fill);
    const filled = grid.flat().filter(Boolean).length;
    if (filled < FILL[0] * w * h || filled > FILL[1] * w * h) {
      return { no: "too thin or too full" };
    }
    const data = cluesOf(grid);
    const { rows, cols } = data;
    const lines = [
      ...rows.map((clue) => ({ clue, length: w })),
      ...cols.map((clue) => ({ clue, length: h })),
    ];
    const blanks = lines.filter(({ clue }) => clue.length === 0).length;
    const edges = [rows[0], rows[h - 1], cols[0], cols[w - 1]];
    if (blanks > blank || edges.some((clue) => clue.length === 0)) {
      return { no: "empty lines" };
    }
    if (blankArea(grid) > MOST_BLANK * w * h)
      return { no: "a large blank area" };
    const full = lines.filter(({ clue, length }) => clue[0] === length).length;
    if (full > FULL_LINES) return { no: "too many full lines" };
    // An easy board has a line to start with.
    if (aim === "easy" && !lines.some((l) => settled(l.clue, l.length))) {
      return { no: "no place to start" };
    }
    const { passes, open } = byLines(data);
    if (open > shape.open) return { no: "lines leave too much open" };
    if (passes < shape.passes) return { no: "too few passes" };
    const effort = effortOf(data);
    const [low, high] = window;
    if (effort < low || effort > high) return { no: "outside the window" };
    if (open > 0 && unique(data) !== "unique") return { no: "not unique" };
    if (open > 0 && !oneTryEnds(data)) {
      return { no: "one tried cell does not end it" };
    }
    if (!isNew(rowsOf(grid))) return { no: "too like another" };
    take(rowsOf(grid));
    return {
      data,
      effort,
      facts: {
        width: w,
        height: h,
        "filled cells": filled,
        passes,
        "open cells": open,
        "empty lines": blanks,
        "full lines": full,
      },
    };
  };

  return {
    make,
    // The one shuffle a turn of this type takes does nothing.
    same: (data) =>
      TURNS.map((turn) =>
        lookOf(
          exam,
          exam.vary(
            data,
            turn,
            shuffler(() => 0),
          ),
        ),
      ).sort()[0],
    effortOf,
    known(data) {
      const grid = solve(data);
      if (grid) take(grid);
    },
  };
};
