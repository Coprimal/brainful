// Makes boards of Leaps: random numbers and empty cells, changed a few at a time
// until the shortest way has the aim's length and the goal is as hard to come to
// as the aim asks.
import type { Ranked } from "../../src/core/level.ts";
import type { JumpData } from "../../src/core/types/jump.ts";
import {
  type Board,
  DIRS,
  isEasy,
  isGoal,
  land,
  MIN_SIDE,
  parseBoard,
  solve,
} from "../../src/core/types/jump-sim.ts";
import { TURNS, turnCell, turnRows } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";

type Range = readonly [least: number, most: number];

/** What the boards of an aim are like. */
type Shape = {
  sides: Range;
  /** Cells that are left empty. */
  empty: Range;
  leaps: Range;
  /** The least cells to get to from which no way leads to the goal. */
  traps: number;
  /** Cells from which one leap lands on the goal. */
  last: Range;
  /** Changes tried on a board to come closer to the aim. */
  steps: number;
};

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  easy: {
    sides: [3, 3],
    empty: [0, 0],
    leaps: [2, 3],
    traps: 0,
    last: [1, 8],
    steps: 0,
  },
  medium: {
    sides: [4, 4],
    empty: [0, 2],
    leaps: [4, 5],
    traps: 0,
    last: [1, 2],
    steps: 0,
  },
  hard: {
    sides: [5, 6],
    empty: [1, 5],
    leaps: [7, 14],
    traps: 3,
    last: [1, 1],
    steps: 300,
  },
};

/** The efforts of each aim, set around the hand-made levels. */
const EFFORTS: Readonly<Record<Ranked, Range>> = {
  easy: [0, 320],
  medium: [330, 700],
  hard: [750, 9_999],
};

const PER_LEAP = 100;
const PER_TRAP = 50;

type Study = {
  leaps: number;
  /** Cells the piece can get to from which no way leads to the goal. */
  traps: number;
  /** Cells from which one leap lands on the goal. */
  last: number;
  cells: number;
};

function study(b: Board): Study | null {
  const way = solve(b, b.start);
  if (way === null) return null;
  const traps = b.far.filter(
    (_, i) => solve(b, b.start, i) !== null && solve(b, i) === null,
  ).length;
  const last = b.far.filter((_, i) =>
    DIRS.some((dir) => {
      const to = land(b, i, dir);
      return to >= 0 && isGoal(b, to);
    }),
  ).length;
  return {
    leaps: way.length,
    traps,
    last,
    cells: b.far.filter((far) => far >= 0).length,
  };
}

const scoreOf = ({ leaps, traps, cells }: Study): number =>
  PER_LEAP * leaps + PER_TRAP * traps + cells;

function effortOf(data: unknown): number {
  const b = parseBoard(data);
  const found = b && study(b);
  if (!found) throw new Error("effortOf: a board without a way to its goal");
  return scoreOf(found);
}

/** The board without its empty lines on the edges, down to `least` lines. No
 * leap lands there, and none can come back from beyond. */
function trimmed({ rows, start }: JumpData, least: number): JumpData {
  const empty = (line: string) => /^\.*$/.test(line);
  let [x, y] = start;
  let out = [...rows];
  while (out.length > least && empty(out[0])) {
    out = out.slice(1);
    y--;
  }
  while (out.length > least && empty(out[out.length - 1])) out.pop();
  const column = (at: number) => out.map((row) => row[at]).join("");
  while (out[0].length > least && empty(column(0))) {
    out = out.map((row) => row.slice(1));
    x--;
  }
  while (out[0].length > least && empty(column(out[0].length - 1))) {
    out = out.map((row) => row.slice(0, -1));
  }
  return { rows: out, start: [x, y] };
}

/** The board with one sign for every number the piece can never land on: such
 * numbers make no difference to the play. */
function played({ rows, start }: JumpData): JumpData {
  const b = parseBoard({ rows, start }) as Board;
  const reached = new Set([b.start]);
  for (const at of reached) {
    for (const dir of DIRS) {
      const to = land(b, at, dir);
      if (to >= 0) reached.add(to);
    }
  }
  return {
    rows: rows.map((row, y) =>
      [...row]
        .map((c, x) => (/[1-6]/.test(c) && !reached.has(y * b.w + x) ? "?" : c))
        .join(""),
    ),
    start,
  };
}

/** The least text over the 8 turns of the board as it is played, the start
 * turned along. */
function same(data: unknown): string {
  const { rows, start } = trimmed(played(data as JumpData), 1);
  const [w, h] = [rows[0].length, rows.length];
  return TURNS.map((turn) => {
    const at = turnCell({ x: start[0], y: start[1] }, w, h, turn);
    return `${turnRows(rows, turn).join("/")} ${at.x},${at.y}`;
  }).sort()[0];
}

const between = (next: () => number, [least, most]: Range): number =>
  least + Math.floor(next() * (most - least + 1));

/** A board as a text of cells, its width, its goal and its start. */
type Draft = { cells: string[]; w: number; start: number };

const dataOf = ({ cells, w, start }: Draft): JumpData => ({
  rows: Array.from({ length: cells.length / w }, (_, y) =>
    cells.slice(y * w, (y + 1) * w).join(""),
  ),
  start: [start % w, Math.floor(start / w)],
});

/** The numbers a cell of the board can hold: none leaps off both ways. */
const digit = (next: () => number, w: number, h: number) =>
  String(between(next, [1, Math.max(w, h) - 1]));

function drawn(next: () => number, shape: Shape): Draft {
  const w = between(next, shape.sides);
  const h = between(next, shape.sides);
  const cells = Array.from({ length: w * h }, () => digit(next, w, h));
  const taken = new Set<number>();
  const free = () => {
    let i = Math.floor(next() * cells.length);
    while (taken.has(i)) i = Math.floor(next() * cells.length);
    taken.add(i);
    return i;
  };
  cells[free()] = "*";
  const start = free();
  for (let n = between(next, shape.empty); n > 0; n--) cells[free()] = ".";
  return { cells, w, start };
}

/** One to three numbers drawn anew; an empty cell may move. */
function changed(next: () => number, { cells, w, start }: Draft): Draft {
  const out = [...cells];
  const h = out.length / w;
  for (let n = between(next, [1, 3]); n > 0; n--) {
    const i = Math.floor(next() * out.length);
    if (i === start || out[i] === "*") continue;
    if (out[i] === ".") {
      const to = Math.floor(next() * out.length);
      if (to === start || out[to] === "*") continue;
      out[i] = digit(next, w, h);
      out[to] = ".";
    } else {
      out[i] = digit(next, w, h);
    }
  }
  return { cells: out, w, start };
}

/** How close a board is to the aim: the more, the closer. */
function closeness(draft: Draft, shape: Shape): number {
  const b = parseBoard(dataOf(draft));
  const found = b && study(b);
  if (!found) return Number.NEGATIVE_INFINITY;
  const short = Math.max(0, shape.leaps[0] - found.leaps);
  const over = Math.max(0, found.last - shape.last[1]);
  const safe = Math.max(0, shape.traps - found.traps);
  return -1000 * short - 100 * (over + safe) + found.leaps + found.traps / 10;
}

const within = (n: number, [least, most]: Range) => n >= least && n <= most;

const jump: Generator = {
  make(next, aim) {
    const shape = SHAPES[aim];
    let draft = drawn(next, shape);
    let close = closeness(draft, shape);
    for (let step = 0; step < shape.steps; step++) {
      const other = changed(next, draft);
      const nearer = closeness(other, shape);
      if (nearer >= close) {
        draft = other;
        close = nearer;
      }
      if (close >= 0) break;
    }
    const data = trimmed(dataOf(draft), MIN_SIDE);
    const b = parseBoard(data);
    const found = b && study(b);
    if (!b || !found) return { no: "no way" };
    if (aim === "easy" ? !isEasy(b) : isEasy(b)) {
      return { no: aim === "easy" ? "not easy" : "easy" };
    }
    if (!within(found.leaps, shape.leaps)) return { no: "leaps off the aim" };
    if (found.traps < shape.traps) return { no: "too few dead ends" };
    if (!within(found.last, shape.last)) {
      return { no: "too many ways in to the goal" };
    }
    const effort = scoreOf(found);
    if (!within(effort, EFFORTS[aim])) return { no: "effort off the aim" };
    return {
      data,
      effort,
      facts: {
        columns: data.rows[0].length,
        rows: data.rows.length,
        "empty cells": data.rows.join("").split(".").length - 1,
        leaps: found.leaps,
        "dead ends": found.traps,
        "cells that lead to the goal": found.last,
      },
    };
  },
  same,
  effortOf,
};

export const maker = (): Generator => ({ ...jump });
