import type { DemoText, KeyRow } from "../../help/script.ts";
import type { Band } from "../../help/tap.ts";
import type { Jump, PegsData } from "./logic.ts";

// The pure part of the pegs guide: a row of five holes the hand plays, one
// wrong jump first, then the rules, each with a strip, and the keys. No DOM,
// no i18n runtime.

/** Smaller than any level. */
export const DEMO: PegsData = { rows: [".oo.o"] };
/** Leaves two pegs that can't meet. */
export const WRONG: Jump = { from: 2, over: 1, to: 0 };
export const RIGHT: readonly Jump[] = [
  { from: 1, over: 2, to: 3 },
  { from: 4, over: 3, to: 2 },
];
/** The peg that jumps wrong, the Undo button, then the two right jumps. */
export const TAPS = ["c2", "undo", "c1", "c4"];
/** The wrong jump stands a while; so does the first right one. */
export const RESTS: readonly Band[] = [
  { from: 0, to: 0, rest: 1700 },
  { from: 2, to: 2, rest: 700 },
];

/** `next`: the board after, drawn beside it; `picked`: a peg with its rings. */
export type Strip = { d: PegsData; next?: PegsData; picked?: number };

export const RULES: readonly { text: DemoText; strip: Strip }[] = [
  {
    text: {
      en: "Jump a neighbor into the empty hole behind; it comes off.",
      vi: "Nhảy qua viên kề bên vào lỗ trống, viên đó bị ăn.",
    },
    strip: { d: { rows: ["oo."] }, next: { rows: ["..o"] } },
  },
  {
    text: {
      en: "It jumps up, down, left or right. Tap a ring to choose.",
      vi: "Nhảy lên, xuống, trái, phải. Chạm vòng tròn để chọn.",
    },
    strip: {
      d: { rows: ["##.##", "##o##", ".ooo.", "##o##", "##.##"] },
      picked: 12,
    },
  },
  {
    text: {
      en: "The last peg may stand anywhere.",
      vi: "Viên cuối cùng đứng ở đâu cũng được.",
    },
    strip: { d: { rows: [".o."] } },
  },
];

/** The instruction: what a tap does, and the goal. */
export const TEXT: DemoText = {
  en: "Tap a peg to jump over another. Leave just one.",
  vi: "Chạm để nhảy qua viên khác. Chừa lại một viên.",
};

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["←", "↑", "→", "↓"],
    text: { en: "Move over the board", vi: "Di chuyển trên bàn" },
  },
  {
    keys: ["Space", "Enter"],
    text: {
      en: "Pick a peg up, then an arrow jumps",
      vi: "Nhấc viên, rồi mũi tên để nhảy",
    },
  },
  {
    keys: ["Backspace"],
    text: { en: "Take the last jump back", vi: "Lùi lại một bước" },
  },
];
