import type { DemoText, KeyRow } from "../../help/script.ts";
import type { Band } from "../../help/tap.ts";
import type { Locale } from "../../i18n";

// The pure part of the balance guide: the four rules, one row each, every
// row a tiny strip of the game's cells with one empty cell and a short
// caption. Each strip shows its own rule alone: the wrong fill breaks no
// other rule (so the "three" strip is a 3-cell piece of a line, as any full
// line with three alike is also off balance). One row at a time lights up
// and the hand fills its empty cell. Where the first tap (a circle) breaks
// the row's rule, that circle shows red and a second tap turns it into the
// square, as the game cycles. No DOM, no i18n runtime.

export type Rule = "count" | "three" | "same" | "diff";

export type RuleRow = {
  rule: Rule;
  /** The strip, left to right: `0` circle, `1` square, `.` the cell to fill. */
  cells: string;
  /** A mark on the edge after cell `x` (between x and x + 1). */
  mark?: { x: number; kind: "=" | "x" };
  /** What the empty cell takes. */
  v: "0" | "1";
};

export const ROWS = [
  { rule: "count", cells: "10.1", v: "0" },
  { rule: "three", cells: "00.", v: "1" },
  { rule: "same", cells: "0.", mark: { x: 0, kind: "=" }, v: "0" },
  { rule: "diff", cells: "0.", mark: { x: 0, kind: "x" }, v: "1" },
] as const satisfies readonly RuleRow[];

/** How many taps a fill takes: 1 for a circle, 2 for a square. */
export const tapsOf = (v: string) => (v === "0" ? 1 : 2);

/** The index of each row's first tap. */
export const FIRST_TAP = ROWS.map((_, k) =>
  ROWS.slice(0, k).reduce((sum, r) => sum + tapsOf(r.v), 0),
);

/** Tap targets in order: one id per tap (a second tap has its own target, so
 * a press never stays on from the first). */
export const TAPS = ROWS.flatMap((r, k) =>
  tapsOf(r.v) === 1 ? [`r${k}`] : [`r${k}`, `r${k}b`],
);

/** One band per row: lit from the glide to its cell until its symbol lands. */
export const BANDS: readonly Band[] = ROWS.map((r, k) => ({
  from: FIRST_TAP[k] ?? 0,
  to: (FIRST_TAP[k] ?? 0) + tapsOf(r.v) - 1,
}));

/** Each rule in a few words, next to its strip. */
export const RULE_TEXT: Record<Locale, Record<Rule, string>> = {
  en: {
    count: "Each row and column: half circles, half squares",
    three: "No three alike side by side",
    same: "Cells joined by = are the same",
    diff: "Cells joined by × are different",
  },
  vi: {
    count: "Mỗi hàng, cột: nửa hình tròn, nửa hình vuông",
    three: "Không có ba hình giống nhau liền nhau",
    same: "Hai ô nối bằng = thì giống nhau",
    diff: "Hai ô nối bằng × thì khác nhau",
  },
};

/** The instruction under the demo: how to play a cell. */
export const TEXT: DemoText = {
  en: "Tap a cell to switch: empty, circle, square.",
  vi: "Chạm vào ô để đổi: trống, tròn, vuông.",
};

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["←", "↑", "→", "↓"],
    text: { en: "Move between cells", vi: "Di chuyển giữa các ô" },
  },
  {
    keys: ["Space", "Enter"],
    text: {
      en: "Switch: empty, circle, square",
      vi: "Đổi: trống, tròn, vuông",
    },
  },
  {
    keys: ["O", "1"],
    text: { en: "Circle", vi: "Tròn" },
  },
  {
    keys: ["S", "2"],
    text: { en: "Square", vi: "Vuông" },
  },
  {
    keys: ["Backspace", "0"],
    text: { en: "Clear the cell", vi: "Xoá ô" },
  },
];
