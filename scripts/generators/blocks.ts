// Makes boards of Blocks: a grid cut into rectangles, a number on one cell of
// each, and numbers that change their cell until the plain steps stop where the
// aim wants them to. A number cannot be taken away: the rules need one in each.
import { canonical } from "../../src/core/canonical.ts";
import type { Ranked } from "../../src/core/level.ts";
import type { Rect } from "../../src/core/rect.ts";
import {
  type BlocksData,
  direct,
  exam,
  unique,
} from "../../src/core/types/blocks.ts";
import type { Clue } from "../../src/core/types/blocks-sim.ts";
import { guessesOf, plainly } from "../../src/core/types/blocks-solve.ts";
import { TURNS, type Turn, turnCell } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";

/** What the boards of an aim are like. */
type Shape = {
  sides: readonly number[];
  /** The largest rectangle, in cells. */
  largest: number;
  /** The most numbers 1, whose rectangle is plain to see. */
  ones: number;
  /** The least number of rectangles that the plain steps draw, without 1s. */
  drawn: number;
  /** The effort, so that no two aims overlap. */
  effort: readonly [least: number, most: number];
};

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  // From 2 rounds on, so that one rectangle leads to another.
  easy: { sides: [4, 5], largest: 6, ones: 0, drawn: 0, effort: [105, 499] },
  medium: { sides: [6, 7], largest: 9, ones: 1, drawn: 3, effort: [640, 849] },
  hard: {
    sides: [8, 9, 10],
    largest: 12,
    ones: 1,
    drawn: 1,
    effort: [850, 9999],
  },
};

/** Numbers that change their cell, each kept when it does not go astray. */
const SEARCHES = 30;

/** The board cut into rectangles, each of two cells or more where one fits. */
function cut(side: number, largest: number, next: () => number): Rect[] {
  const used = Array<boolean>(side * side).fill(false);
  const rects: Rect[] = [];
  for (;;) {
    const i = used.indexOf(false);
    if (i < 0) return rects;
    const [x, y] = [i % side, Math.floor(i / side)];
    const fits: Rect[] = [];
    for (let w = 1; x + w <= side && !used[i + w - 1]; w++)
      for (let h = 1; y + h <= side && w * h <= largest; h++)
        fits.push({ x, y, w, h });
    const wide = fits.filter(({ w, h }) => w * h > 1);
    const from = wide.length > 0 ? wide : fits;
    const rect = from[Math.floor(next() * from.length)];
    rects.push(rect);
    for (let row = 0; row < rect.h; row++)
      used.fill(true, i + row * side, i + row * side + rect.w);
  }
}

/** A rectangle of a square board, turned with it. */
function turned({ x, y, w, h }: Rect, side: number, turn: Turn): Rect {
  const a = turnCell({ x, y }, side, side, turn);
  const b = turnCell({ x: x + w - 1, y: y + h - 1 }, side, side, turn);
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    w: Math.abs(a.x - b.x) + 1,
    h: Math.abs(a.y - b.y) + 1,
  };
}

/** The same board always gets its numbers in the same order. */
const boardOf = (w: number, h: number, clues: readonly Clue[]): BlocksData => ({
  w,
  h,
  clues: [...clues].sort((a, b) => a.y - b.y || a.x - b.x),
});

function effortOf(data: unknown): number {
  const { clues } = data as BlocksData;
  const { rects, rounds } = plainly(data as BlocksData);
  return (
    clues.length +
    50 * rounds +
    30 * (clues.length - rects.length) +
    Math.round(1000 * Math.log10(1 + guessesOf(data as BlocksData)))
  );
}

const blocks: Generator = {
  make(next, aim) {
    const { sides, largest, ones, drawn, effort: window } = SHAPES[aim];
    const side = sides[Math.floor(next() * sides.length)];
    // The cut leaves the small ones for the lower right, so it is turned.
    const turn = TURNS[Math.floor(next() * TURNS.length)];
    const rects = cut(side, largest, next).map((r) => turned(r, side, turn));
    if (rects.filter(({ w, h }) => w * h === 1).length > ones) {
      return { no: "too many numbers 1" };
    }
    const clueIn = ({ x, y, w, h }: Rect): Clue => ({
      x: x + Math.floor(next() * w),
      y: y + Math.floor(next() * h),
      n: w * h,
    });
    let clues = rects.map(clueIn);
    /** How far the board is from the aim: 0 when it is of its kind. */
    const astray = (board: BlocksData): number => {
      if (unique(board) !== "unique") return Number.POSITIVE_INFINITY;
      const begun = plainly(board).rects.filter(({ w, h }) => w * h > 1);
      if (begun.length < drawn) return 10_000;
      const effort = effortOf(board);
      return Math.max(window[0] - effort, effort - window[1], 0);
    };
    let far = astray(boardOf(side, side, clues));
    for (let i = 0; i < SEARCHES && far > 0; i++) {
      const k = Math.floor(next() * rects.length);
      const changed = clues.map((c, j) => (j === k ? clueIn(rects[k]) : c));
      const now = astray(boardOf(side, side, changed));
      if (now > far) continue;
      clues = changed;
      far = now;
    }
    const data = boardOf(side, side, clues);
    if (far > 0) {
      return { no: far < Infinity ? "not of its aim" : "more than one way" };
    }
    if (direct(data) !== (aim === "easy")) {
      return { no: aim === "easy" ? "not direct" : "too plain" };
    }
    const { rects: plain, rounds } = plainly(data);
    return {
      data,
      effort: effortOf(data),
      facts: {
        side,
        rectangles: rects.length,
        "largest number": Math.max(...data.clues.map(({ n }) => n)),
        "drawn by plain steps": plain.length,
        rounds,
        guesses: guessesOf(data),
      },
    };
  },
  same: (data) =>
    TURNS.map((turn) => {
      const other = exam.vary(data, turn, (list) => [...list]) as BlocksData;
      return canonical(boardOf(other.w, other.h, other.clues));
    })
      .sort()
      .at(0) as string,
  effortOf,
};

export const maker = (): Generator => ({ ...blocks });
