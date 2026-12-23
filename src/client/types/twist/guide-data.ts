import type { Turn } from "../../board/turns.ts";
import type { Kind } from "../../help/drag.ts";
import type { DemoText, KeyRow } from "../../help/script.ts";
import type { Band } from "../../help/tap.ts";
import type { PictureData, State } from "./logic.ts";

// The pure part of the twist guide: a small board the hand plays to its goal,
// the rules, each with a strip, and the keys. No DOM, no i18n runtime.

/** Not a level: a tap, then a drag back round another dot. */
export const DEMO: PictureData = {
  rows: ["bba", "abb", "aab"],
  goal: ["aba", "bbb", "aba"],
};
export const WAY: readonly [Turn, Turn] = [
  { on: "00", by: 1 },
  { on: "11", by: -1 },
];
/** The drag of the second turn: from the cell right above its dot to the one
 * at the left, cells [x, y]. */
export const PULL: readonly (readonly [number, number])[] = [
  [2, 1],
  [1, 1],
];
export const TAPS = ["tap", "hold", "let-go"] as const;
export const KINDS: readonly Kind[] = ["tap", "start", "end"];
/** Each board stands a moment, the solved one before the check comes. */
export const PAUSES: readonly Band[] = [
  { from: 0, to: 0, rest: 700 },
  { from: 2, to: 2, rest: 900 },
];

/** The rules: a block before and after a turn, or the ways to drag it. */
export const RULES: readonly {
  text: DemoText;
  from: State;
  to?: State;
}[] = [
  {
    text: {
      en: "Tap a dot: the four cells around it turn clockwise.",
      vi: "Chạm chấm: bốn ô quanh nó xoay theo chiều kim đồng hồ.",
    },
    from: "bacc",
    to: "cbca",
  },
  {
    text: {
      en: "Or drag around the dot to turn them either way.",
      vi: "Hoặc kéo quanh chấm để xoay theo chiều nào cũng được.",
    },
    from: "bacc",
  },
];

/** The instruction: what the player does, and the goal. */
export const TEXT: DemoText = {
  en: "Turn blocks of four cells. Make the board match the goal.",
  vi: "Xoay các khối bốn ô. Xếp bàn giống hình đích.",
};

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["←", "↑", "→", "↓"],
    text: { en: "Go to another block", vi: "Chuyển sang khối khác" },
  },
  {
    keys: ["Enter"],
    text: { en: "Turn it clockwise", vi: "Xoay theo chiều kim đồng hồ" },
  },
  {
    keys: ["Shift", "Enter"],
    text: { en: "Turn it the other way", vi: "Xoay ngược chiều kim đồng hồ" },
  },
  {
    keys: ["Backspace"],
    text: { en: "Take the last turn back", vi: "Lùi lại một lần xoay" },
  },
];
