import { type Rect, rectOf } from "../../../core/rect.ts";
import type { SumsData } from "../../../core/types/sums-sim.ts";
import type { Kind } from "../../help/drag.ts";
import type { DemoText, KeyRow } from "../../help/script.ts";

// The pure part of the sums guide: a small made-up board the hand plays to the
// end (two pairs that share a digit, then a cell on its own), the rules, each
// with a strip of the same target, and the keys. No DOM, no i18n runtime.

/** Smaller than any level. */
export const DEMO: SumsData = { rows: ["232", "151"], target: 5 };

/** A move: from cell (x0, y0) to cell (x1, y1); a tap when they are equal. */
export type Move = readonly [number, number, number, number];
export const MOVES: readonly Move[] = [
  [0, 0, 1, 0],
  [1, 0, 2, 0],
  [1, 1, 1, 1],
];

/** The hand's targets, in order: a tap's cell, or a drag's two ends. */
export type Target = { id: string; x: number; y: number; kind: Kind };
export const TARGETS: readonly Target[] = MOVES.flatMap(
  ([x0, y0, x1, y1], m): Target[] =>
    x0 === x1 && y0 === y1
      ? [{ id: `m${m}`, x: x0, y: y0, kind: "tap" }]
      : [
          { id: `m${m}a`, x: x0, y: y0, kind: "start" },
          { id: `m${m}b`, x: x1, y: y1, kind: "end" },
        ],
);
export const TAPS: readonly string[] = TARGETS.map((t) => t.id);
export const KINDS: readonly Kind[] = TARGETS.map((t) => t.kind);

/** What each move finds, and the target that finds it. */
export const FOUND: readonly { r: Rect; after: number }[] = MOVES.map(
  ([x0, y0, x1, y1], m) => ({
    r: rectOf({ x: x0, y: y0 }, { x: x1, y: y1 }),
    after: TAPS.indexOf(x0 === x1 && y0 === y1 ? `m${m}` : `m${m}b`),
  }),
);

/** The word over the board, as in the game. */
export const TARGET: DemoText = { en: "Target", vi: "Tổng cần tìm" };

/** A rule's strip: a row of digits with rectangles on it. `wrong`: they add
 * up to something else. */
export type Strip = {
  rows: readonly string[];
  rects: readonly Rect[];
  wrong?: boolean;
};

const row = (x: number, w: number): Rect => ({ x, y: 0, w, h: 1 });

export const RULES: readonly { text: DemoText; strip: Strip }[] = [
  {
    text: {
      en: "Find every rectangle whose digits add up to the target",
      vi: "Tìm mọi hình chữ nhật có tổng bằng số cần tìm",
    },
    strip: { rows: ["231"], rects: [row(0, 2)] },
  },
  {
    text: {
      en: "One cell on its own counts too",
      vi: "Một ô đứng riêng cũng được tính",
    },
    strip: { rows: ["451"], rects: [row(1, 1)] },
  },
  {
    text: {
      en: "Rectangles may share cells",
      vi: "Các hình có thể dùng chung ô",
    },
    strip: { rows: ["232"], rects: [row(0, 2), row(1, 2)] },
  },
  {
    text: {
      en: "A wrong one shows its sum, then goes away",
      vi: "Hình sai sẽ hiện tổng của nó rồi biến mất",
    },
    strip: { rows: ["243"], rects: [row(0, 2)], wrong: true },
  },
];

/** The instruction under the demo. */
export const TEXT: DemoText = {
  en: "Drag to outline a rectangle; tap for a single cell.",
  vi: "Kéo để vẽ hình chữ nhật; chạm để chọn một ô.",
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
      en: "Pick one corner, then the opposite one",
      vi: "Chọn một góc, rồi góc đối diện",
    },
  },
  {
    keys: ["Backspace"],
    text: { en: "Take back the last one found", vi: "Bỏ hình vừa tìm được" },
  },
  {
    keys: ["Esc"],
    text: { en: "Cancel the corner", vi: "Huỷ góc đã chọn" },
  },
];
