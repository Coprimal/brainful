import {
  type Clue,
  check,
  levelProblem,
  MAX_SIDE,
  MIN_SIDE,
  type TrailData,
  type Wall,
} from "../../../core/types/trail-sim.ts";
import type { Cell } from "../../board/pointer";
import { DELTA } from "../../board/steps.ts";
import type { EditorResult, Problem } from "../../create/editor.ts";
import { isRecord } from "../../store/guest.ts";
import type { Path } from "./path.ts";

// The pure part of the trail editor. The author draws one line through every
// cell and marks steps of it; the numbers come from the marks, and the line is
// the solution. Each edit gives a new document, or the very same one when
// nothing changes or the edit is refused, so that it makes no undo step.

/**
 * `path`: as in a submission. `walls`: as in the level. `marks`: the steps of
 * the path that the author marked, rising. The two ends always have a number,
 * so they need no mark: `marksOf` adds them.
 */
export type Doc = {
  v: 1;
  w: number;
  h: number;
  path: Path;
  marks: number[];
  walls: Wall[];
};

const START_SIDE = 4;

export const blank = (): Doc => ({
  v: 1,
  w: START_SIDE,
  h: START_SIDE,
  path: [],
  marks: [],
  walls: [],
});

type Board = Pick<Doc, "w" | "h" | "walls">;

/**
 * The sides and walls, by the rules of the level. Any two numbers do here. No
 * wall comes twice, so even 8 × 8 stays below the most walls a level may have.
 */
const isBoard = (board: Record<keyof Board, unknown>): board is Board =>
  Array.isArray(board.walls) &&
  levelProblem({
    ...board,
    clues: [
      { x: 0, y: 0, n: 1 },
      { x: 1, y: 0, n: 2 },
    ],
  }) === undefined;

/**
 * A line from any cell, by the rules of the game: side by side, no cell twice,
 * no wall between. With a number on its start only, a good line can fail only
 * for the cells left or the end.
 */
function isLine({ w, h, walls }: Board, path: unknown): path is Path {
  if (!Array.isArray(path)) return false;
  if (path.length === 0) return true;
  const start: unknown = path[0];
  // `check` takes the clue below for a good one.
  if (!Array.isArray(start) || !start.every(Number.isInteger)) return false;
  const clues: Clue[] = [{ x: start[0], y: start[1], n: 1 }];
  const found = check({ w, h, walls, clues }, path);
  return (
    !found.ok && (found.reason === "cells-left" || found.reason === "bad-end")
  );
}

const isMarks = (v: unknown, path: Path): v is number[] =>
  Array.isArray(v) &&
  v.every(
    (step, i) =>
      Number.isInteger(step) &&
      step > (i === 0 ? 0 : v[i - 1]) &&
      step < path.length,
  );

export function read(raw: unknown): Doc | null {
  if (!isRecord(raw)) return null;
  const { v, w, h, path, marks, walls } = raw;
  const board = { w, h, walls };
  if (v !== 1 || !isBoard(board)) return null;
  if (!isLine(board, path) || !isMarks(marks, path)) return null;
  return {
    v,
    w: board.w,
    h: board.h,
    path,
    marks,
    // The level takes a wall with nothing more in it.
    walls: board.walls.map(({ x, y, side }) => ({ x, y, side })),
  };
}

/** The steps that have a number, both ends too: the first one is number 1. */
export const marksOf = ({ path, marks }: Doc): number[] =>
  path.length === 0 ? [] : [...new Set([0, ...marks, path.length - 1])];

/** The step of the path on `cell`, or -1. */
export const stepAt = ({ path }: Doc, cell: Cell): number =>
  path.findIndex(([x, y]) => x === cell.x && y === cell.y);

const NO_LINE: Problem = {
  text: {
    en: "There is no line yet. Press a cell and drag through all the others.",
    vi: "Chưa có đường đi. Hãy nhấn vào một ô rồi kéo qua tất cả các ô khác.",
  },
};
const CELLS_LEFT: Problem["text"] = {
  en: "The line must go through every cell. Some are still left.",
  vi: "Đường đi phải qua mọi ô. Vẫn còn ô chưa đi qua.",
};

/** The level so far, also of a path that is not complete. */
function levelOf(doc: Doc): TrailData {
  const { w, h, path, walls } = doc;
  const numbered = new Set(marksOf(doc));
  const clues = path
    .filter((_, step) => numbered.has(step))
    .map(([x, y], i) => ({ x, y, n: i + 1 }));
  return walls.length > 0 ? { w, h, clues, walls } : { w, h, clues };
}

export function toData(doc: Doc): EditorResult {
  const { w, h, path } = doc;
  if (path.length === 0) return { problems: [NO_LINE] };
  const cells = Array.from({ length: w * h }, (_, i) => ({
    x: i % w,
    y: Math.floor(i / w),
  })).filter((cell) => stepAt(doc, cell) < 0);
  if (cells.length > 0) return { problems: [{ text: CELLS_LEFT, cells }] };
  return { data: levelOf(doc), solution: { path } };
}

/** `doc` with `change`; `doc` itself when that is the same. */
function edited(doc: Doc, change: Partial<Doc>): Doc {
  const next = { ...doc, ...change };
  return JSON.stringify(next) === JSON.stringify(doc) ? doc : next;
}

/** Another path from the same start: the marks behind its end go. */
const withPath = (doc: Doc, path: Path): Doc =>
  edited(doc, { path, marks: doc.marks.filter((step) => step < path.length) });

/**
 * A drag enters `cell`: back to it when it is on the path, else one step on.
 * The same document for a cell the path cannot step to.
 */
export function step(doc: Doc, cell: Cell): Doc {
  const at = stepAt(doc, cell);
  if (at >= 0) return withPath(doc, doc.path.slice(0, at + 1));
  const path: Path = [...doc.path, [cell.x, cell.y]];
  return doc.path.length > 0 && isLine(doc, path) ? withPath(doc, path) : doc;
}

/** Whether a drag's live tail may reach toward `cell`: one step on or back. */
export function canStep(doc: Doc, cell: Cell): boolean {
  const at = stepAt(doc, cell);
  return at < 0 ? step(doc, cell) !== doc : at === doc.path.length - 2;
}

/**
 * A press on `cell`: as a drag, and it also starts the path, or moves a start
 * that has no step yet. Refused when the document is the same and the cell is
 * not on the path.
 */
export function press(doc: Doc, cell: Cell): Doc {
  const next = step(doc, cell);
  if (next !== doc || doc.path.length > 1) return next;
  const path: Path = [[cell.x, cell.y]];
  return isLine(doc, path) ? withPath(doc, path) : doc;
}

/** One step off the end; the start goes last. */
export const back = (doc: Doc): Doc => withPath(doc, doc.path.slice(0, -1));

/** Marks a step or takes its mark away. The ends always keep their number. */
export function toggleMark(doc: Doc, step: number): Doc {
  const { path, marks } = doc;
  if (!(step > 0 && step < path.length - 1)) return doc;
  return edited(doc, {
    marks: marks.includes(step)
      ? marks.filter((mark) => mark !== step)
      : [...marks, step].sort((a, b) => a - b),
  });
}

/**
 * Puts up a wall or takes it down. The same document when it is refused: the
 * path crosses it, or it is not between two cells.
 */
export function toggleWall(doc: Doc, { x, y, side }: Wall): Doc {
  const others = doc.walls.filter(
    (wall) => wall.x !== x || wall.y !== y || wall.side !== side,
  );
  const walls =
    others.length < doc.walls.length ? others : [...others, { x, y, side }];
  const board = { w: doc.w, h: doc.h, walls };
  return isBoard(board) && isLine(board, doc.path)
    ? edited(doc, { walls })
    : doc;
}

/** `to` within the limits; the old side when it is no whole number. */
const sideOf = (to: number, old: number) =>
  Number.isInteger(to) ? Math.min(MAX_SIDE, Math.max(MIN_SIDE, to)) : old;

/**
 * The top left corner stays. A smaller board cuts the path at its first cell
 * outside.
 */
export function resize(doc: Doc, toW: number, toH: number): Doc {
  const w = sideOf(toW, doc.w);
  const h = sideOf(toH, doc.h);
  const out = doc.path.findIndex(([x, y]) => x >= w || y >= h);
  const walls = doc.walls.filter((wall) => isBoard({ w, h, walls: [wall] }));
  return withPath(
    edited(doc, { w, h, walls }),
    out < 0 ? doc.path : doc.path.slice(0, out),
  );
}

/** Nothing left but the size. */
export const clear = (doc: Doc): Doc =>
  edited(doc, { path: [], marks: [], walls: [] });

/** Tries for each cell to turn the line: enough that no snake is left. */
const TURNS = 60;

/**
 * A random line through every cell. It starts as a snake; each turn joins one
 * end to a cell beside it and opens the line there, so it always stays whole.
 */
export function randomPath(w: number, h: number, random: () => number): Path {
  const path: Path = Array.from({ length: w * h }, (_, i) => {
    const y = Math.floor(i / w);
    return [y % 2 === 0 ? i % w : w - 1 - (i % w), y];
  });
  const dirs = Object.values(DELTA);
  for (let n = 0; n < TURNS * w * h; n++) {
    if (random() < 0.5) path.reverse();
    const [x, y] = path.at(-1) ?? [0, 0];
    const [dx, dy] = dirs[Math.floor(random() * dirs.length)] ?? [0, 0];
    const at = path.findIndex((c) => c[0] === x + dx && c[1] === y + dy);
    if (at >= 0) path.push(...path.splice(at + 1).reverse());
  }
  return path;
}

/** A random line. The marks and walls belonged to the old one: they go. */
export const randomize = (doc: Doc, random: () => number): Doc =>
  edited(doc, { path: randomPath(doc.w, doc.h, random), marks: [], walls: [] });

const isFull = ({ w, h }: Doc, path: Path) => path.length === w * h;

/**
 * The path of `second`, a submission as `verify` takes it; null when it is no
 * line through every cell of this board.
 */
export function secondPath(doc: Doc, second: unknown): Path | null {
  const path = isRecord(second) ? second.path : null;
  return isLine(doc, path) && isFull(doc, path) ? path : null;
}

/**
 * The step to mark next so that fewer other solutions are left, or null when
 * the path is not complete or each step has a number. It is in the middle of
 * the longest stretch where `second` goes another way; without a second
 * solution, in the middle of the longest gap between two numbers.
 *
 * A number there often leaves `second` a solution, as it only says what comes
 * after what. So a step that rules `second` out goes first: without that, a
 * 6 × 6 board needs about 28 numbers in place of 11.
 */
export function suggestMark(doc: Doc, second: unknown): number | null {
  const { path } = doc;
  if (!isFull(doc, path)) return null;
  const other = secondPath(doc, second);
  const numbered = new Set(marksOf(doc));
  const isFree = (step: number) => !numbered.has(step);
  const rulesOut = (step: number) =>
    isFree(step) && !check(levelOf(toggleMark(doc, step)), other).ok;

  /** The fitting step nearest the middle of the longest stretch with one. */
  const middle = (steps: number[], fits: (step: number) => boolean) => {
    const stretches: number[][] = [];
    for (const step of steps) {
      const last = stretches.at(-1);
      if (last?.at(-1) === step - 1) last.push(step);
      else stretches.push([step]);
    }
    return stretches
      .sort((a, b) => b.length - a.length)
      .flatMap((stretch) => {
        const off = (step: number) =>
          Math.abs(2 * step - (stretch[0] ?? 0) - (stretch.at(-1) ?? 0));
        return stretch.filter(fits).sort((a, b) => off(a) - off(b));
      })[0];
  };

  const steps = [...path.keys()];
  const differing = other
    ? steps.filter((step) => path[step]?.join() !== other[step]?.join())
    : [];
  return (
    middle(differing, rulesOut) ??
    middle(differing, isFree) ??
    middle(steps.filter(isFree), isFree) ??
    null
  );
}
