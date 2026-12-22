import {
  allClosed,
  type Board,
  edgesOf,
  type FenceData,
  linesOf,
  loopFrom,
  parseEdges,
  parseRows,
  problemOf,
} from "../../../core/types/fence-sim.ts";
import { solve } from "../../../core/types/fence-solve.ts";

// The pure part of the fence board: a mark per side (empty, line, cross), the
// side a tap means, the lines a drag draws from dot to dot, what is wrong with
// a number, and the hint. No DOM, no i18n.

/** Marks of the sides, by side index (see core `Board`). */
export type Marks = readonly number[];
export const EMPTY = 0;
export const LINE = 1;
export const CROSS = 2;

type Point = { x: number; y: number };

export const boardOf = (d: FenceData): Board =>
  parseRows(d.rows) ?? {
    w: 0,
    h: 0,
    clues: [],
    flat: 0,
    ends: [],
    around: [],
    at: [],
  };

export const blank = (b: Board): Marks => b.ends.map(() => EMPTY);
export const linesIn = (marks: Marks): boolean[] =>
  marks.map((m) => m === LINE);
export const submissionOf = (b: Board, marks: Marks) =>
  edgesOf(b, linesIn(marks));
export const isSolved = (b: Board, marks: Marks) =>
  !problemOf(b, linesIn(marks));

/** The marks of a submission; none when it does not fit the board. */
export const reviewMarks = (b: Board, submission: unknown): Marks =>
  parseEdges(b, submission)?.map((on) => (on ? LINE : EMPTY)) ?? blank(b);

/** Empty, line, cross, and empty again. */
export const cycled = (marks: Marks, side: number): Marks =>
  marks.map((m, e) => (e === side ? (m + 1) % 3 : m));

/** Where dot `d` is, in board units. */
export const dotAt = (b: Board, d: number): Point => ({
  x: d % (b.w + 1),
  y: Math.floor(d / (b.w + 1)),
});

/** The side nearest to a point; one outside the board counts for its border. */
export function sideAt(b: Board, p: Point): number {
  const x = Math.min(Math.max(Math.floor(p.x), 0), b.w - 1);
  const y = Math.min(Math.max(Math.floor(p.y), 0), b.h - 1);
  const far = [p.y - y, x + 1 - p.x, y + 1 - p.y, p.x - x];
  return b.around[y * b.w + x]?.[far.indexOf(Math.min(...far))] ?? 0;
}

/**
 * A drag: a pen that steps from dot to dot behind the pointer. The first side
 * it takes says what it does: over a line it erases, else it draws. Going
 * back over the last side takes that side back.
 */
export type Stroke = {
  /** The marks before the drag. */
  base: Marks;
  marks: Marks;
  dot: number;
  trail: readonly number[];
  erase: boolean;
};

export function startStroke(b: Board, marks: Marks, p: Point): Stroke {
  const x = Math.min(Math.max(Math.round(p.x), 0), b.w);
  const y = Math.min(Math.max(Math.round(p.y), 0), b.h);
  const dot = y * (b.w + 1) + x;
  return { base: marks, marks, dot, trail: [], erase: false };
}

/** The pointer goes this far from the pen (in cells) before it steps: past
 * half way, so it never flickers between two dots. */
const REACH = 0.6;

/** The side from the pen toward `p`, along the axis it is further on; with
 * `reach`, only once the pointer is that far. -1: none. */
export function sideToward(b: Board, dot: number, p: Point, reach = 0) {
  const at = dotAt(b, dot);
  const dx = p.x - at.x;
  const dy = p.y - at.y;
  const beside = (far: number, step: number) =>
    Math.abs(far) > reach
      ? (b.at[dot] ?? []).find((e) =>
          b.ends[e]?.includes(dot + Math.sign(far) * step),
        )
      : undefined;
  const flat = beside(dx, 1);
  const upright = beside(dy, b.w + 1);
  const side =
    Math.abs(dx) >= Math.abs(dy) ? (flat ?? upright) : (upright ?? flat);
  return side ?? -1;
}

/** The stroke after the pointer came to `p`; the same one when the pen stays. */
export function follow(b: Board, from: Stroke, p: Point): Stroke {
  let s = from;
  for (let n = 0; n < b.at.length; n++) {
    const side = sideToward(b, s.dot, p, REACH);
    if (side < 0) break;
    const [a, z] = b.ends[side] ?? [0, 0];
    const dot = a === s.dot ? z : a;
    const back = s.trail[s.trail.length - 1] === side;
    const erase = s.trail.length > 0 ? s.erase : s.base[side] === LINE;
    let mark = erase ? EMPTY : LINE;
    // Taken back, unless the drag went over it once before.
    const again = s.trail.indexOf(side) < s.trail.length - 1;
    if ((back && !again) || (erase && s.base[side] !== LINE))
      mark = s.base[side] ?? EMPTY;
    s = {
      base: s.base,
      marks: s.marks.map((m, e) => (e === side ? mark : m)),
      dot,
      trail: back ? s.trail.slice(0, -1) : [...s.trail, side],
      erase,
    };
  }
  return s;
}

export type Look = {
  /** Each number: right, wrong or not there yet. */
  clues: ("done" | "wrong" | "open")[];
  /** The dots where more than two lines meet. */
  branches: number[];
  /** Every line is part of a closed loop. */
  closed: boolean;
};

/** What the board says about the lines so far. Too few lines at a number are
 * wrong only once everything drawn is closed. */
export function lookOf(b: Board, marks: Marks): Look {
  const on = linesIn(marks);
  const closed = allClosed(b, on);
  return {
    clues: b.clues.map((want, i) => {
      const lines = linesOf(on, b.around[i] ?? []);
      if (lines === want) return "done";
      return lines > want || closed ? "wrong" : "open";
    }),
    branches: b.at.flatMap((sides, d) => (linesOf(on, sides) > 2 ? d : [])),
    closed,
  };
}

/** The solved loop as polygon points. */
export function loopPoints(b: Board, marks: Marks): string {
  const on = linesIn(marks);
  return (loopFrom(b, on, on.indexOf(true)) ?? [])
    .map((d) => dotAt(b, d))
    .map(({ x, y }) => `${x},${y}`)
    .join(" ");
}

export type Hint = { sides: readonly number[]; marks: Marks };

/** Finds the solution once; then each hint is a look at the board. */
export function createHints(d: FenceData) {
  const b = boardOf(d);
  let goal: boolean[] | null | undefined;

  /**
   * One wrong line or cross put right; else all sides of the number that
   * needs the fewest lines; else one missing line.
   */
  const next = (marks: Marks): Hint | null => {
    goal ??= parseEdges(b, solve(d));
    if (!goal) return null;
    const right = goal.map((on) => (on ? LINE : CROSS));
    const settle = (sides: readonly number[]): Hint => ({
      sides,
      marks: marks.map((m, e) => (sides.includes(e) ? (right[e] ?? m) : m)),
    });
    const wrong = marks.findIndex((m, e) => m !== EMPTY && m !== right[e]);
    if (wrong >= 0) return settle([wrong]);
    const missing = (e: number) => right[e] === LINE && marks[e] !== LINE;
    const cells = b.around
      .filter((sides, i) => (b.clues[i] ?? -1) > 0 && sides.some(missing))
      .sort((p, q) => p.filter(missing).length - q.filter(missing).length);
    if (cells[0]) return settle(cells[0].filter((e) => marks[e] !== right[e]));
    const side = right.findIndex((_, e) => missing(e));
    return side < 0 ? null : settle([side]);
  };

  return { next };
}
