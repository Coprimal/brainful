import type { Turn } from "../../board/turns.ts";
import type { Kind } from "../../help/drag.ts";
import type { DemoText, KeyRow } from "../../help/script.ts";
import type { Band } from "../../help/tap.ts";
import type { PictureData, State } from "./logic.ts";

// The pure part of the shift guide: a small board the hand plays to its goal,
// the rules, each with a strip, and the keys. No DOM, no i18n runtime.

/** Not a level: a row, then a column. */
export const DEMO: PictureData = {
  rows: ["bba", "bba", "aba"],
  goal: ["aba", "bbb", "aba"],
};
export const WAY: readonly Turn[] = [
  { on: "r0", by: 1 },
  { on: "c2", by: 1 },
];
/** Where the hand takes hold and lets go, turn by turn: cells [x, y]. */
export const HAND: readonly (readonly [number, number])[] = [
  [0, 0],
  [1, 0],
  [2, 0],
  [2, 1],
];
export const TAPS = HAND.map((_, k) => `t${k}`);
export const KINDS: readonly Kind[] = ["start", "end", "start", "end"];
/** Each board stands a moment, the solved one before the check comes. */
export const PAUSES: readonly Band[] = [
  { from: 1, to: 1, rest: 500 },
  { from: 3, to: 3, rest: 900 },
];

/** The rules: a row before and after one push, or with its arrows. */
export const RULES: readonly {
  text: DemoText;
  from: State;
  to?: State;
}[] = [
  {
    text: {
      en: "What goes out on one side comes back on the other.",
      vi: "Ô bị đẩy ra bên này quay lại ở bên kia.",
    },
    from: "bac",
    to: "cba",
  },
  {
    text: {
      en: "Or tap an arrow: the line moves one cell that way.",
      vi: "Hoặc chạm mũi tên: hàng dịch một ô về phía đó.",
    },
    from: "bac",
  },
];

/** The instruction: what a drag does, and the goal. */
export const TEXT: DemoText = {
  en: "Drag a row or a column. Make the board match the goal.",
  vi: "Kéo một hàng hoặc một cột. Xếp bàn giống hình đích.",
};

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["←", "↑", "→", "↓"],
    text: { en: "Move the frame", vi: "Di chuyển khung" },
  },
  {
    keys: ["Shift", "←", "↑", "→", "↓"],
    text: { en: "Push its row or column", vi: "Đẩy hàng hoặc cột của khung" },
  },
  {
    keys: ["Backspace"],
    text: { en: "Take the last push back", vi: "Lùi lại một lần đẩy" },
  },
];
