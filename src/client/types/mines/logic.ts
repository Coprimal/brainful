import {
  areaOf,
  check,
  type MinesData,
  mineCells,
  minesOf,
} from "../../../core/types/mines-sim.ts";
import {
  type Known,
  nextProof,
  type Step,
  startKnown,
} from "../../../core/types/mines-solve.ts";

// The pure part of the mines board: one mark per cell (row-major). A flag is
// the player's own note; a flagged cell does not open. No DOM, no i18n.

export const CLOSED = 0;
export const OPEN = 1;
export const FLAG = 2;
export type Mark = typeof CLOSED | typeof OPEN | typeof FLAG;
export type Marks = readonly Mark[];

/** The board at its opening, with the flags of `marks` when given. */
export const opening = (d: MinesData, marks?: Marks): Mark[] =>
  startKnown(d).map((k, i) =>
    k === false ? OPEN : marks?.[i] === FLAG ? FLAG : CLOSED,
  );

/** A flag set or taken away; the same board on an open cell. */
export const flagged = (marks: Marks, i: number): Marks =>
  marks[i] === OPEN
    ? marks
    : marks.map((m, j) => (j === i ? (m === FLAG ? CLOSED : FLAG) : m));

export type Opened =
  | { kind: "none" }
  | { kind: "mine" }
  /** `cells`: those that open, nearest first. */
  | { kind: "open"; marks: Marks; cells: number[] };

/** Opens cell `i`: with its whole empty area, but for the flagged cells. */
export function openAt(d: MinesData, marks: Marks, i: number): Opened {
  if (marks[i] !== CLOSED) return { kind: "none" };
  if (minesOf(d)[i]) return { kind: "mine" };
  const area = areaOf(d, i, (j) => marks[j] === FLAG);
  const cells = area.filter((j) => marks[j] === CLOSED);
  const on = new Set(cells);
  return {
    kind: "open",
    marks: marks.map((m, j) => (on.has(j) ? OPEN : m)),
    cells,
  };
}

/** The cells still closed, as handed in. */
export const closedCells = (marks: Marks): number[] =>
  marks.flatMap((m, i) => (m === OPEN ? [] : [i]));

export const solvedBy = (d: MinesData, marks: Marks): boolean =>
  check(d, closedCells(marks)).ok;

/** Mines less flags; under 0 when there are too many flags. */
export const minesLeft = (d: MinesData, marks: Marks): number =>
  mineCells(d).length - marks.filter((m) => m === FLAG).length;

/** Every number, with the mines as flags. */
export const doneMarks = (d: MinesData): Mark[] =>
  minesOf(d).map((mine) => (mine ? FLAG : OPEN));

/** A submission's board, only when the core rules accept it; else the start. */
export function reviewMarks(d: MinesData, submission: unknown): Mark[] {
  const mines = (submission as { mines?: unknown } | null)?.mines;
  return check(d, mines).ok ? doneMarks(d) : opening(d);
}

export type Hint = {
  kind: "unflag" | "flag" | "open";
  i: number;
  /** The numbers it follows from. */
  by: number[];
  /** The step that tells (mines-solve.ts); null for a wrong flag. */
  step: Step | null;
};

/**
 * One hint: takes a wrong flag away; when there is none, opens or flags a cell
 * proven by the simplest step from the open numbers and the player's flags.
 * Null when solved.
 */
export function nextHint(d: MinesData, marks: Marks): Hint | null {
  if (solvedBy(d, marks)) return null;
  const mines = minesOf(d);
  const wrong = marks.findIndex((m, i) => m === FLAG && !mines[i]);
  if (wrong >= 0) return { kind: "unflag", i: wrong, by: [], step: null };
  const known: Known = marks.map((m) => (m === CLOSED ? null : m === FLAG));
  const p = nextProof(d, known);
  if (p)
    return {
      kind: p.mine ? "flag" : "open",
      i: p.cells[0] ?? 0,
      by: p.by,
      step: p.step,
    };
  const i = marks.findIndex((m, j) => m === CLOSED && !mines[j]);
  return i < 0 ? null : { kind: "open", i, by: [], step: null };
}
