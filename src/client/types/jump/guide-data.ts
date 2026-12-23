import type { JumpData } from "../../../core/types/jump-sim.ts";
import type { DemoText, KeyRow } from "../../help/script.ts";
import type { Band } from "../../help/tap.ts";
import type { Dir } from "./logic.ts";

// The pure part of the jump guide: a small board the hand plays, one leap
// into a dead cell first, then the rules, each with a strip, and the keys. No
// DOM, no i18n runtime.

/** Smaller than any level's way: one trap beside the start. */
export const DEMO: JumpData = { rows: ["112", "221", "*12"], start: [1, 0] };
/** Into the middle: no leap of two fits from there. */
export const WRONG: Dir = "D";
export const RIGHT = "RDL";
/** The cell of the wrong leap, the Undo button, then the right cells. */
export const TAPS = ["c4", "undo", "c2", "c8", "c6"];
/** The dead cell stands a while; so does each right leap. */
export const RESTS: readonly Band[] = [
  { from: 0, to: 0, rest: 1700 },
  { from: 2, to: 2, rest: 800 },
  { from: 3, to: 3, rest: 800 },
];

/** A row of cells, the piece on the first one; `been`: used before. */
export type Strip = { row: string; been?: readonly number[] };

export const RULES: readonly { text: DemoText; strip: Strip }[] = [
  {
    text: {
      en: "The number on the piece says how many cells it leaps.",
      vi: "Số trên quân là số ô nó phải nhảy.",
    },
    strip: { row: "3112" },
  },
  {
    text: {
      en: "It leaps over any cell. It can't land on an empty one.",
      vi: "Nhảy qua ô nào cũng được, nhưng không đáp vào ô trống.",
    },
    strip: { row: "3.21" },
  },
  {
    text: {
      en: "It must land on the flag. Leaping over it does not count.",
      vi: "Phải đáp đúng lá cờ. Nhảy qua nó thì chưa tính.",
    },
    strip: { row: "2*13" },
  },
  {
    text: {
      en: "Cells you have used are tinted. You can use them again.",
      vi: "Ô đã đi được tô màu. Bạn vẫn nhảy lại được.",
    },
    strip: { row: "3121", been: [1, 3] },
  },
];

/** The instruction: what a tap does, and the goal. */
export const TEXT: DemoText = {
  en: "Tap a marked cell to leap there. Reach the flag.",
  vi: "Chạm một ô có viền để nhảy tới. Hãy đến lá cờ.",
};

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["←", "↑", "→", "↓"],
    text: { en: "Leap that way", vi: "Nhảy về hướng đó" },
  },
  {
    keys: ["W", "A", "S", "D"],
    text: { en: "The same", vi: "Giống phím mũi tên" },
  },
  {
    keys: ["Backspace"],
    text: { en: "Take the last leap back", vi: "Lùi lại một bước" },
  },
];
