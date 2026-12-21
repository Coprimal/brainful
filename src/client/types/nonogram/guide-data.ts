import type { NonogramData } from "../../../core/types/nonogram-sim.ts";
import type { DemoText } from "../../help/script.ts";
import type { Band } from "../../help/tap.ts";
import type { Locale } from "../../i18n";
import { act, CROSS, EMPTY, FILL, lineStates, type Mark } from "./logic.ts";

// The pure part of the pixel guide: the three rules, one row each, every row a
// tiny board of the game's cells with its numbers and a short caption. The
// hand taps cells as the game does (each tap cycles empty, filled, crossed).
// On the "runs" strip (one row, "2 1") it fills three cells in a row first:
// one run too long, so the row's numbers show red until the hand taps that
// cell again (crossed: empty) and fills the right cell. The "cols" strip is
// one column, "2 1" stacked above it: the same numbers read top to bottom;
// the hand fills 2 cells, skips one, fills 1. The "both" 3 x 3
// board is an X whose column numbers stack ("1" over "1": two runs, read top
// to bottom); its top two rows are given. The hand fills the bottom middle
// cell, which leaves its row possible but makes the middle column one run of
// 2 (red), taps it again (crossed), then fills the two bottom corners.
// No DOM, no i18n runtime.

export type Rule = "runs" | "cols" | "both";

export type Strip = {
  rule: Rule;
  w: number;
  h: number;
  rows: readonly (readonly number[])[];
  cols: readonly (readonly number[])[];
  /** Draw the column numbers (a one-row strip's would only distract). */
  showCols: boolean;
  /** Draw the row numbers (a one-column strip's would only distract). */
  showRows: boolean;
  /** The board before the hand: rows of `#` (filled) and `.`. */
  given: readonly string[];
  /** The hand's taps, [x, y], in order. */
  taps: readonly (readonly [number, number])[];
};

export const STRIPS = [
  {
    rule: "runs",
    w: 6,
    h: 1,
    rows: [[2, 1]],
    cols: [[1], [1], [], [], [1], []],
    showCols: false,
    showRows: true,
    given: ["......"],
    taps: [
      [0, 0],
      [1, 0],
      [2, 0],
      [2, 0],
      [4, 0],
    ],
  },
  {
    rule: "cols",
    w: 1,
    h: 4,
    rows: [[1], [1], [], [1]],
    cols: [[2, 1]],
    showCols: true,
    showRows: false,
    given: [".", ".", ".", "."],
    taps: [
      [0, 0],
      [0, 1],
      [0, 3],
    ],
  },
  {
    rule: "both",
    w: 3,
    h: 3,
    rows: [[1, 1], [1], [1, 1]],
    cols: [[1, 1], [1], [1, 1]],
    showCols: true,
    showRows: true,
    given: ["#.#", ".#.", "..."],
    taps: [
      [1, 2],
      [1, 2],
      [0, 2],
      [2, 2],
    ],
  },
] as const satisfies readonly Strip[];

/** A strip as core level data. */
export const dataOf = (s: Strip): NonogramData => ({
  w: s.w,
  h: s.h,
  rows: s.rows.map((c) => [...c]),
  cols: s.cols.map((c) => [...c]),
});

/** The strip's given marks. */
export const givenOf = (s: Strip): Mark[] =>
  [...s.given.join("")].map((c) => (c === "#" ? FILL : EMPTY));

/** The marks after each tap, as the game plays them (the tap cycle). */
export function boardsOf(s: Strip): Mark[][] {
  let marks = givenOf(s);
  return s.taps.map(([x, y]) => {
    marks = act(marks, s.w, { x, y });
    return marks;
  });
}

/**
 * A tile the hand fills: cell `i`, shown from the landing of local tap
 * `from` until the landing of tap `until` (none: to the end). One with an
 * `until` is a wrong try the hand takes back.
 */
export type TileSpan = { i: number; from: number; until?: number };

/** Every tile the strip's taps fill, in tap order. */
export function tilesOf(s: Strip): TileSpan[] {
  const out: TileSpan[] = [];
  const open = new Map<number, TileSpan>();
  boardsOf(s).forEach((marks, j) => {
    const [x, y] = s.taps[j] ?? [0, 0];
    const i = y * s.w + x;
    if (marks[i] === FILL) {
      const t = { i, from: j };
      open.set(i, t);
      out.push(t);
    } else {
      const t = open.get(i);
      if (t) t.until = j;
      open.delete(i);
    }
  });
  return out;
}

/** A cross a tap leaves: cell `i`, from the landing of local tap `from`. */
export type CrossSpan = { i: number; from: number };

/** Every cross the strip's taps leave (a wrong try tapped again). */
export function crossesOf(s: Strip): CrossSpan[] {
  const out: CrossSpan[] = [];
  boardsOf(s).forEach((marks, j) => {
    const [x, y] = s.taps[j] ?? [0, 0];
    const i = y * s.w + x;
    if (marks[i] === CROSS) out.push({ i, from: j });
  });
  return out;
}

/** A line shown red: line `k` (rows, then columns) during local tap `at`. */
export type RedSpan = { k: number; at: number };

/** The lines the game would show red after each tap (shown lines only). */
export function redsOf(s: Strip): RedSpan[] {
  const out: RedSpan[] = [];
  const d = dataOf(s);
  boardsOf(s).forEach((marks, j) => {
    lineStates(d, marks).forEach((st, k) => {
      if (st !== "wrong") return;
      if (k >= s.h && !s.showCols) return;
      if (k < s.h && !s.showRows) return;
      out.push({ k, at: j });
    });
  });
  return out;
}

/** The index of each strip's first tap. */
export const FIRST_TAP = STRIPS.map((_, k) =>
  STRIPS.slice(0, k).reduce((sum, s) => sum + s.taps.length, 0),
);

/** Tap targets in order: one id per tap. */
export const TAPS: readonly string[] = STRIPS.flatMap((s, k) =>
  s.taps.map((_, j) => `r${k}t${j}`),
);

/** One band per strip: lit from the glide to its first cell until its last
 * tap lands. */
export const BANDS: readonly Band[] = STRIPS.map((s, k) => ({
  from: FIRST_TAP[k] ?? 0,
  to: (FIRST_TAP[k] ?? 0) + s.taps.length - 1,
}));

/** Each rule in a few words, next to its board. */
export const RULE_TEXT: Record<Locale, Record<Rule, string>> = {
  en: {
    runs: "Each number is how many cells in a row to fill; there is always at least one empty cell between two runs",
    cols: "Numbers above a column work the same, read top to bottom",
    both: "Every row and every column must match its numbers",
  },
  vi: {
    runs: "Mỗi số là số ô liền nhau phải tô; giữa hai dãy ô đã tô luôn có ít nhất 1 ô trống",
    cols: "Số phía trên một cột cũng vậy, đọc từ trên xuống",
    both: "Mỗi hàng và mỗi cột đều phải khớp với số của nó",
  },
};

/** The instruction under the demo: the tap cycle. */
export const TEXT: DemoText = {
  en: "Tap to fill, tap again to mark ✕, again to clear.",
  vi: "Chạm để tô, chạm lại để gạch ✕, lần nữa để xoá.",
};

/** Under the instruction: what the cross is for (it is only a note). */
export const CROSS_NOTE: Record<Locale, string> = {
  en: "✕ marks a cell you know is empty. It counts as empty; it is just a note to help you think.",
  vi: "Dấu ✕ đánh dấu ô bạn chắc chắn để trống. Nó được tính như ô trống, chỉ là ghi chú nháp giúp bạn suy luận.",
};
