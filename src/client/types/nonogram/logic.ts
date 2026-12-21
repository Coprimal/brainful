import {
  check,
  clues,
  EMPTY as EMPTY_CHAR,
  FILLED as FILLED_CHAR,
  filledOf as gridFilled,
  linesDone,
  matches,
  type NonogramData,
} from "../../../core/types/nonogram-sim.ts";
import { solve, solveLine } from "../../../core/types/nonogram-solve.ts";
import { CELL_MAX, gutterSize } from "../../board/size.ts";

// The pure part of the pixel board. The board is one mark per cell
// (row-major): empty, filled or crossed (a cross is the player's own note
// "this one is empty"; it counts as empty everywhere the rules look).
//
// Input rules:
//   - a tap (or Space / Enter) cycles its cell: empty, filled, crossed,
//     empty again;
//   - a drag repeats its start cell's change along one straight line: the
//     axis locks on the first other cell (ties go to the row), and only the
//     cells in the start cell's old state change. So a drag from an empty
//     cell fills the empty ones, from a filled cell crosses the filled ones,
//     from a cross clears the crosses, and never touches the rest;
//   - a right-click (or X) crosses one cell, or clears a cross.
// Also the clue states, the submission, the hint (one step toward the
// level's solution) and the board's layout in cell units. No DOM, no i18n.

export const EMPTY = 0;
export const FILL = 1;
export const CROSS = 2;
export type Mark = typeof EMPTY | typeof FILL | typeof CROSS;
export type Marks = readonly Mark[];
export type Cell = { x: number; y: number };

/** An empty board for the level. */
export const blank = (d: NonogramData): Mark[] =>
  new Array<Mark>(d.w * d.h).fill(EMPTY);

/** A tap's change: empty to filled, filled to crossed, crossed to empty. */
export const nextMark = (cur: Mark): Mark =>
  cur === EMPTY ? FILL : cur === FILL ? CROSS : EMPTY;

/** A right-click's (or X's) change: a cross, or empty again from a cross. */
export const crossMark = (cur: Mark): Mark => (cur === CROSS ? EMPTY : CROSS);

/** x: along a row; y: along a column. */
export type Axis = "x" | "y";

/**
 * The axis a drag from `a` locks to once the pointer is on cell `b`, or null
 * while it is still on `a`. A diagonal step goes to the longer way, a tie to
 * the row.
 */
export function lockAxis(a: Cell, b: Cell): Axis | null {
  const dx = Math.abs(b.x - a.x);
  const dy = Math.abs(b.y - a.y);
  if (dx === 0 && dy === 0) return null;
  return dx >= dy ? "x" : "y";
}

/**
 * The cells of a drag from `a` toward `b` on `axis`, `a` first: `b`
 * projected onto a's row (x) or column (y) and kept on the board. Only `a`
 * without an axis.
 */
export function linePath(
  a: Cell,
  b: Cell,
  axis: Axis | null,
  w: number,
  h: number,
): Cell[] {
  if (!axis) return [a];
  const out: Cell[] = [];
  if (axis === "x") {
    const to = Math.min(w - 1, Math.max(0, b.x));
    const step = to >= a.x ? 1 : -1;
    for (let x = a.x; x !== to + step; x += step) out.push({ x, y: a.y });
  } else {
    const to = Math.min(h - 1, Math.max(0, b.y));
    const step = to >= a.y ? 1 : -1;
    for (let y = a.y; y !== to + step; y += step) out.push({ x: a.x, y });
  }
  return out;
}

/** `base` with every cell of `path` that holds `from` turned to `to`. */
export function paint(
  base: Marks,
  w: number,
  path: readonly Cell[],
  from: Mark,
  to: Mark,
): Mark[] {
  const next = [...base];
  for (const { x, y } of path) {
    const i = y * w + x;
    if (next[i] === from) next[i] = to;
  }
  return next;
}

/** One cell changed by `change`: the tap cycle, or `crossMark`. */
export function act(
  base: Marks,
  w: number,
  c: Cell,
  change: (cur: Mark) => Mark = nextMark,
): Mark[] {
  const cur = base[c.y * w + c.x] ?? EMPTY;
  return paint(base, w, [c], cur, change(cur));
}

/** Each cell filled or not (a cross is empty). */
export const filledOf = (marks: Marks): boolean[] =>
  marks.map((m) => m === FILL);

/**
 * done: the line's filled cells give its clue (dimmed). wrong: the line
 * already cannot give it, judged only from the player's own marks: more
 * filled cells than the clue's sum, a run longer than its longest, or every
 * cell decided (filled or crossed) without matching. open: anything else.
 */
export type LineState = "done" | "wrong" | "open";

function lineState(marks: Marks, clue: readonly number[]): LineState {
  const filled = filledOf(marks);
  if (matches(filled, clue)) return "done";
  const sum = clue.reduce((s, r) => s + r, 0);
  const longest = clue.reduce((m, r) => Math.max(m, r), 0);
  let count = 0;
  let run = 0;
  for (const on of filled) {
    run = on ? run + 1 : 0;
    if (on) count++;
    if (run > longest) return "wrong";
  }
  if (count > sum) return "wrong";
  return marks.includes(EMPTY) ? "open" : "wrong";
}

/** Each line's cells (row-major indices): the h rows, then the w columns,
 * in core `lines`' order. */
export function lineCells(w: number, h: number): number[][] {
  const out: number[][] = [];
  for (let y = 0; y < h; y++)
    out.push(Array.from({ length: w }, (_, x) => y * w + x));
  for (let x = 0; x < w; x++)
    out.push(Array.from({ length: h }, (_, y) => y * w + x));
  return out;
}

/** Each line's state: the h rows (top to bottom), then the w columns. */
export function lineStates(d: NonogramData, marks: Marks): LineState[] {
  const all = clues(d);
  return lineCells(d.w, d.h).map((cells, k) =>
    lineState(
      cells.map((i) => marks[i] ?? EMPTY),
      all[k] as number[],
    ),
  );
}

/** Whether the filled cells match every clue (crosses count as empty). */
export const solvedBy = (d: NonogramData, marks: Marks): boolean =>
  linesDone(d, filledOf(marks)).every(Boolean);

/** The submission: the grid as rows of `#` (filled) and `.` (empty). */
export function submissionOf(d: NonogramData, marks: Marks) {
  const grid: string[] = [];
  for (let y = 0; y < d.h; y++) {
    let row = "";
    for (let x = 0; x < d.w; x++)
      row += marks[y * d.w + x] === FILL ? FILLED_CHAR : EMPTY_CHAR;
    grid.push(row);
  }
  return { grid };
}

/** A solved submission's marks, only when verify accepts it; else blank. */
export function reviewMarks(d: NonogramData, submission: unknown): Mark[] {
  const grid = (submission as { grid?: unknown } | null)?.grid;
  if (!check(d, grid).ok) return blank(d);
  return gridFilled(grid as string[]).map((on) => (on ? FILL : EMPTY));
}

const solutions = new WeakMap<NonogramData, boolean[] | null>();

/** The level's solution (cells filled or not), solved once per level data. */
export function solutionOf(d: NonogramData): boolean[] | null {
  if (!solutions.has(d)) {
    const grid = solve(d);
    solutions.set(d, grid ? gridFilled(grid) : null);
  }
  return solutions.get(d) ?? null;
}

/**
 * clear: a filled cell that should be empty; uncross: a cross on a cell that
 * should be filled; fill: a cell to fill. `i` is the cell, row-major.
 */
export type Hint = { kind: "clear" | "uncross" | "fill"; i: number };

/**
 * One step toward the solution: a wrong mark first (reading order), else a
 * missing filled cell, preferring one that line logic on the player's own
 * marks already forces (the first in reading order), else the first missing
 * one. Null when solved or unsolvable.
 */
export function nextHint(d: NonogramData, marks: Marks): Hint | null {
  if (solvedBy(d, marks)) return null;
  const sol = solutionOf(d);
  if (!sol) return null;
  for (let i = 0; i < sol.length; i++) {
    if (marks[i] === FILL && !sol[i]) return { kind: "clear", i };
    if (marks[i] === CROSS && sol[i]) return { kind: "uncross", i };
  }
  const known = marks.map((m) => (m === FILL ? 1 : m === CROSS ? 0 : -1));
  const all = clues(d);
  let forced = -1;
  lineCells(d.w, d.h).forEach((cells, k) => {
    const out = solveLine(
      cells.map((i) => known[i] as number),
      all[k] as number[],
    );
    if (!out) return;
    out.forEach((v, j) => {
      const i = cells[j] as number;
      if (v === 1 && marks[i] !== FILL && (forced < 0 || i < forced))
        forced = i;
    });
  });
  if (forced >= 0) return { kind: "fill", i: forced };
  const missing = sol.findIndex((on, i) => on && marks[i] !== FILL);
  return missing < 0 ? null : { kind: "fill", i: missing };
}

/** The marks after a hint. */
export function applyHint(marks: Marks, hint: Hint): Mark[] {
  const next = [...marks];
  next[hint.i] = hint.kind === "fill" ? FILL : EMPTY;
  return next;
}

// The clue gutters, in cell units. Numbers are drawn at FONT (a share of a
// cell, smaller on big cells so a 4 x 4 board's numbers stay modest); the
// widths below over-estimate a digit so a gutter never clips its row.

/** The clue numbers' largest size, as a share of a cell. */
export const FONT_MAX = 0.6;
/** The clue numbers' largest size in px (on a board's biggest cells). */
const FONT_PX = 15;
/** A digit's advance, as a share of the font size (tabular figures). */
const DIGIT = 0.66;
/** The room between two numbers of a row, as a share of the font size. */
export const GAP = 0.5;
/** The step between two numbers of a column, as a share of the font size. */
export const LINE = 1.15;
/** Room between the numbers and the grid, and on the outer edge. */
export const NEAR = 0.3;
const FAR = 0.1;

const digits = (n: number) => String(n).length;

/** A clue's numbers, "0" for an empty line. */
export const numbersOf = (clue: readonly number[]): number[] =>
  clue.length === 0 ? [0] : [...clue];

/** A row clue's width in cell units at `font`. */
function rowWidth(clue: readonly number[], font: number): number {
  const ns = numbersOf(clue);
  const chars = ns.reduce((s, n) => s + digits(n), 0);
  return font * (chars * DIGIT + (ns.length - 1) * GAP);
}

export type Layout = {
  /** The clue font, in cell units. */
  font: number;
  /** The row clues' gutter (left of the grid), in cell units. */
  left: number;
  /** The column clues' gutter (above the grid), in cell units. */
  top: number;
  /** The board's widest size in px, gutters included. */
  maxWidth: number;
};

/** The clue gutters (cell units) for `d`'s clues at `font`. */
export function guttersAt(d: NonogramData, font: number) {
  const left = Math.max(...d.rows.map((c) => rowWidth(c, font))) + NEAR + FAR;
  const depth = Math.max(...d.cols.map((c) => numbersOf(c).length));
  const top = font * (1 + (depth - 1) * LINE) + NEAR + FAR;
  return { left, top };
}

/** The board's layout: the clue font, the gutters and the widest size. */
export function layoutOf(d: NonogramData): Layout {
  const first = guttersAt(d, FONT_MAX);
  const widest = gutterSize(d.w, d.h, first.left, first.top, Infinity).cell;
  const font = Math.min(FONT_MAX, FONT_PX / Math.min(widest, CELL_MAX));
  const { left, top } = guttersAt(d, font);
  const maxWidth = gutterSize(d.w, d.h, left, top, Infinity).width;
  return { font, left, top, maxWidth };
}
