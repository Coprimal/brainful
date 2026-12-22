import type { DemoText, KeyRow } from "../../help/script.ts";
import type { KnightData, Walk } from "./logic.ts";

// The pure part of the knight guide: a small board the hand plays to the end,
// the rules, each with a strip, and the keys. No DOM, no i18n runtime.

/** Smaller than any level; the hand taps the squares in this order. */
export const DEMO: { d: KnightData; walk: Walk } = {
  d: { rows: ["...", ".#.", "S.."] },
  walk: [6, 1, 8, 3, 2, 7, 0, 5],
};

/** `path`: the corners of the first jump, drawn over the board (cells). */
export type Strip = {
  d: KnightData;
  walk: Walk;
  path?: readonly (readonly [number, number])[];
};

export const RULES: readonly { text: DemoText; strip: Strip }[] = [
  {
    text: {
      en: "The knight jumps two squares straight, then one to the side.",
      vi: "Quân mã nhảy hai ô thẳng rồi một ô sang bên.",
    },
    strip: {
      d: { rows: ["...", "...", "S.."] },
      walk: [6],
      path: [
        [0, 2],
        [0, 0],
        [1, 0],
      ],
    },
  },
  {
    text: {
      en: "It jumps over a dark block, but never lands on it.",
      vi: "Quân mã nhảy qua được khối đậm, nhưng không đáp lên đó.",
    },
    strip: {
      d: { rows: [".S.", ".#.", "..."] },
      walk: [1],
      path: [
        [1, 0],
        [1, 2],
        [2, 2],
      ],
    },
  },
  {
    text: {
      en: "The dots are where it can jump. Land on each square once.",
      vi: "Chấm là ô nhảy tới được. Mỗi ô chỉ đến một lần.",
    },
    strip: { d: DEMO.d, walk: DEMO.walk.slice(0, 5) },
  },
  {
    text: {
      en: "No dot, but squares left? Undo and try another way.",
      vi: "Hết chấm mà còn ô? Hoàn tác rồi thử đường khác.",
    },
    strip: { d: { rows: [".#S", ".#.", "#..", "#.#"] }, walk: [2, 3, 8] },
  },
];

/** The instruction: what to do, and the goal. */
export const TEXT: DemoText = {
  en: "Tap a dot to jump there. Visit every square.",
  vi: "Chạm vào chấm để nhảy tới đó. Đi qua hết mọi ô.",
};

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["←", "→"],
    text: { en: "Go through the dots", vi: "Chuyển giữa các chấm" },
  },
  {
    keys: ["Space", "Enter"],
    text: { en: "Jump there", vi: "Nhảy tới đó" },
  },
  {
    keys: ["Backspace"],
    text: { en: "Take the last jump back", vi: "Lùi lại một bước" },
  },
];
