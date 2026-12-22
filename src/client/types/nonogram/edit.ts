import {
  EMPTY,
  FILLED,
  filledOf,
  lines,
  MAX_SIZE,
  MIN_SIZE,
  runs,
} from "../../../core/types/nonogram-sim.ts";
import type { Cell } from "../../board/pointer";
import type { EditorResult, Problem } from "../../create/editor.ts";
import { isRecord } from "../../store/guest.ts";

// The pure part of the pixel editor. The author draws the picture; the clues
// come from it, and it is the solution. Each edit gives a new document, or the
// very same one when nothing changes, so that it makes no undo step.

/** `rows`: h strings of w characters, `#` (filled) or `.` (empty). */
export type Doc = { v: 1; w: number; h: number; rows: string[] };

const START_SIZE = 5;

export const blank = (): Doc => ({
  v: 1,
  w: START_SIZE,
  h: START_SIZE,
  rows: new Array<string>(START_SIZE).fill(EMPTY.repeat(START_SIZE)),
});

const isSide = (v: unknown): v is number =>
  typeof v === "number" &&
  Number.isInteger(v) &&
  v >= MIN_SIZE &&
  v <= MAX_SIZE;

const isPicture = (v: unknown, w: number, h: number): v is string[] =>
  Array.isArray(v) &&
  v.length === h &&
  v.every(
    (row) =>
      typeof row === "string" &&
      row.length === w &&
      [...row].every((c) => c === FILLED || c === EMPTY),
  );

export function read(raw: unknown): Doc | null {
  if (!isRecord(raw)) return null;
  const { v, w, h, rows } = raw;
  if (v !== 1 || !isSide(w) || !isSide(h) || !isPicture(rows, w, h)) {
    return null;
  }
  return { v, w, h, rows };
}

const NOTHING_DRAWN: Problem = {
  text: {
    en: "The picture is empty. Fill at least one cell.",
    vi: "Hình còn trống. Hãy tô ít nhất một ô.",
  },
};
const ALL_FILLED: Problem = {
  text: {
    en: "Every cell is filled, so there is nothing to solve. Clear at least one.",
    vi: "Ô nào cũng đã tô nên không có gì để giải. Hãy để trống ít nhất một ô.",
  },
};

export function toData({ w, h, rows }: Doc): EditorResult {
  const filled = filledOf(rows);
  if (!filled.includes(true)) return { problems: [NOTHING_DRAWN] };
  if (!filled.includes(false)) return { problems: [ALL_FILLED] };
  const clues = lines(w, h, filled).map(runs);
  return {
    data: { w, h, rows: clues.slice(0, h), cols: clues.slice(h) },
    solution: { grid: rows },
  };
}

const isFilled = ({ rows }: Doc, x: number, y: number) =>
  rows[y]?.[x] === FILLED;

/** A w × h picture from `at`; `doc` itself when that is the same picture. */
function draw(
  doc: Doc,
  w: number,
  h: number,
  at: (x: number, y: number) => boolean,
): Doc {
  const rows = Array.from({ length: h }, (_, y) =>
    Array.from({ length: w }, (_, x) => (at(x, y) ? FILLED : EMPTY)).join(""),
  );
  return rows.join() === doc.rows.join() ? doc : { v: 1, w, h, rows };
}

export const setCell = (doc: Doc, cell: Cell, filled: boolean): Doc =>
  draw(doc, doc.w, doc.h, (x, y) =>
    x === cell.x && y === cell.y ? filled : isFilled(doc, x, y),
  );

/** `to` within the limits; the old side when it is no whole number. */
const sideOf = (to: number, old: number) =>
  Number.isInteger(to) ? Math.min(MAX_SIZE, Math.max(MIN_SIZE, to)) : old;

/**
 * The top left corner stays: columns come and go on the right, rows at the
 * bottom.
 */
export const resize = (doc: Doc, w: number, h: number): Doc =>
  draw(doc, sideOf(w, doc.w), sideOf(h, doc.h), (x, y) => isFilled(doc, x, y));

/**
 * The picture one cell further: `dx` and `dy` are -1, 0 or 1. What leaves on
 * one side comes back in on the other, so nothing is lost and the opposite
 * move takes it back.
 */
export const move = (doc: Doc, dx: number, dy: number): Doc =>
  draw(doc, doc.w, doc.h, (x, y) =>
    isFilled(doc, (x - dx + doc.w) % doc.w, (y - dy + doc.h) % doc.h),
  );

export const invert = (doc: Doc): Doc =>
  draw(doc, doc.w, doc.h, (x, y) => !isFilled(doc, x, y));

export const clear = (doc: Doc): Doc => draw(doc, doc.w, doc.h, () => false);

/**
 * The cells that are not the same in `second`, a submission as `verify` takes
 * it. None when it is no picture of this size.
 */
export function differing({ w, h, rows }: Doc, second: unknown): Cell[] {
  const grid = isRecord(second) ? second.grid : null;
  if (!isPicture(grid, w, h)) return [];
  return rows.flatMap((row, y) =>
    [...row].flatMap((c, x) => (c === grid[y]?.[x] ? [] : [{ x, y }])),
  );
}
