import type { DemoText, KeyRow } from "../../help/script.ts";
import type { Band } from "../../help/tap.ts";
import type { State, Step, SwapData } from "./logic.ts";

// The pure part of the swap guide: a small board the hand plays to its goal,
// the rules, each with a strip, and the keys. No DOM, no i18n runtime.

/** Not a level: two of one kind, one of the other. */
export const DEMO: SwapData = { rows: ["aab."], goal: ["b.aa"] };
/** What the hand taps, in order: a jump, a step, a jump, a step. */
export const WAY: readonly Step[] = [
  { from: 1, to: 3 },
  { from: 0, to: 1 },
  { from: 2, to: 0 },
  { from: 1, to: 2 },
];
export const TAPS = WAY.map((_, k) => `t${k}`);

/** The cells that get their piece for good, and the tap that brings it. */
export const TICKS: readonly { at: number; k: number }[] = [
  { at: 3, k: 0 },
  { at: 0, k: 2 },
  { at: 2, k: 3 },
];

/** The solved board stands with all its ticks before the check comes. */
export const PAUSE: readonly Band[] = [
  { from: WAY.length - 1, to: WAY.length - 1, rest: 900 },
];

/** One row of cells, before and after; or, larger, with the goal's ticks. */
export type Strip = { from: State; to?: State; goal?: State };

export const RULES: readonly { text: DemoText; strip: Strip }[] = [
  {
    text: {
      en: "A piece steps into the empty cell beside it.",
      vi: "Một quân bước vào ô trống bên cạnh.",
    },
    strip: { from: ".a", to: "a." },
  },
  {
    text: {
      en: "Or it jumps over one piece, of either kind. Nothing is taken.",
      vi: "Hoặc nhảy qua một quân bất kỳ. Không quân nào bị ăn.",
    },
    strip: { from: "ab.", to: ".ba" },
  },
  {
    text: {
      en: "A tick: this piece stands as in the goal.",
      vi: "Dấu tích: quân này đã đứng đúng như hình đích.",
    },
    strip: { from: "ba", goal: "b." },
  },
];

/** The instruction: what a tap does, and the goal. */
export const TEXT: DemoText = {
  en: "Tap a piece to move it. Make the board match the goal.",
  vi: "Chạm vào quân để di chuyển. Xếp bàn giống hình đích.",
};

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["←", "↑", "→", "↓"],
    text: { en: "Move over the board", vi: "Di chuyển trên bàn" },
  },
  {
    keys: ["Space", "Enter"],
    text: { en: "Move the piece there", vi: "Di chuyển quân ở đó" },
  },
  {
    keys: ["Backspace"],
    text: { en: "Take the last move back", vi: "Lùi lại một nước" },
  },
];
