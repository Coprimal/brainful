import type { DemoText } from "../../help/script.ts";

// The pure part of the sudoku6 guide: one made-up 2x3 box of the game with
// two empty cells, the two digits the hand puts in, and the instruction. No
// DOM, no i18n runtime.

/** The box, row by row; "." is empty. */
export const BOX = ["1.3", "45."];

/** The digits put down, in order: each one taps its cell, then its pad key. */
export const FILLS = [
  { x: 1, y: 0, d: "2" },
  { x: 2, y: 1, d: "6" },
] as const;

/** Tap targets in order: cell, key, cell, key. */
export const TAPS = FILLS.flatMap((f) => [`c${f.x}${f.y}`, `k${f.d}`]);

/** The instruction: one short sentence under the demo. */
export const TEXT: DemoText = {
  en: "Fill each row, column and box with 1 to 6.",
  vi: "Điền 1 đến 6 vào mỗi hàng, cột và khối.",
};
