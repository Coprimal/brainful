import type { DemoText, KeyRow } from "../../help/script.ts";
import type { Band } from "../../help/tap.ts";
import type { Locale } from "../../i18n";

// The pure part of the sudoku6 guide: a made-up board (not a level), solved
// but for three cells, each the only empty cell of its row, its column or its
// box. The hand fills them one unit at a time while that unit lights up. No
// DOM, no i18n runtime.

export type Unit = "row" | "col" | "box";

/** The board, row by row; "." is empty. */
export const BOARD = [
  "6.4523",
  "352146",
  "235614",
  "4613.2",
  "146235",
  "52.461",
] as const;

/** The digits put down, in order, and the unit each one completes: each one
 * taps its cell, then its pad key, while its unit is lit. */
export const FILLS = [
  { x: 1, y: 0, d: "1", unit: "row" },
  { x: 4, y: 3, d: "5", unit: "col" },
  { x: 2, y: 5, d: "3", unit: "box" },
] as const satisfies readonly { x: number; y: number; d: string; unit: Unit }[];

/** Tap targets in order: cell, key, cell, key ... */
export const TAPS = FILLS.flatMap((f) => [`c${f.x}${f.y}`, `k${f.d}`]);

/** One band per fill: lit from the glide to its cell until its digit lands. */
export const BANDS: readonly Band[] = FILLS.map((_, k) => ({
  from: 2 * k,
  to: 2 * k + 1,
}));

/** The small tag shown with each band. */
export const UNIT_LABEL: Record<Locale, Record<Unit, string>> = {
  en: { row: "Row", col: "Column", box: "Box" },
  vi: { row: "Hàng", col: "Cột", box: "Khối" },
};

/** The instruction: one short sentence under the demo. */
export const TEXT: DemoText = {
  en: "Every row, column and 2×3 box holds 1 to 6 once.",
  vi: "Mỗi hàng, cột và khối 2×3 có đủ 1 đến 6.",
};

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["←", "↑", "→", "↓"],
    text: { en: "Move between cells", vi: "Di chuyển giữa các ô" },
  },
  {
    keys: ["1–6"],
    text: { en: "Write a number", vi: "Điền số" },
  },
  {
    keys: ["Backspace", "Delete", "0"],
    text: { en: "Clear the cell", vi: "Xoá ô" },
  },
];
