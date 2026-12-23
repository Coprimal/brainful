import type { Side, SightData } from "../../../core/types/sight-sim.ts";
import type { DemoText, KeyRow } from "../../help/script.ts";
import type { Band } from "../../help/tap.ts";
import type { Pos } from "./logic.ts";

// The pure part of the sight guide: the strips that show each rule, and a
// made-up 3 x 3 board (not a level) that the hand fills column by column, with
// a wrong shape first. No DOM, no i18n runtime.

/** The demo's board: its middle row stands from the start. */
export const DEMO: SightData = {
  n: 3,
  shapes: 2,
  top: "ba.",
  right: "...",
  bottom: "..b",
  left: "...",
  givens: ["...", ".ba", "..."],
};

/** What the hand tries first, in the cell of the first fill: the edge shape
 * over it turns red, and the hand puts the right shape there instead. */
export const WRONG: Pos & { c: string } = { x: 0, y: 0, c: "a" };

/** The shapes that stay, in order; each follows from its own column. */
export const FILLS: readonly (Pos & { c: string })[] = [
  { x: 0, y: 0, c: "b" },
  { x: 0, y: 2, c: "a" },
  { x: 1, y: 0, c: "a" },
  { x: 2, y: 2, c: "b" },
];

/** Tap targets in order: cell, wrong key, key; then cell, key, cell, key ... */
export const TAPS = FILLS.flatMap((f, k) => [
  `c${f.x}${f.y}`,
  ...(k === 0 ? [`k${WRONG.c}`] : []),
  `k${f.c}`,
]);
/** The tap that selects the cell of fill `k`, and the one that fills it. */
export const cellTap = (k: number) => (k === 0 ? 0 : 2 * k + 1);
export const keyTap = (k: number) => 2 * k + 2;
/** The tap that puts down the wrong shape. */
export const WRONG_TAP = 1;

/** The column that lights up while the taps `from` to `to` are made. */
export const LIT: readonly (Band & { x: number; wrong?: boolean })[] = [
  // The wrong shape stands still long enough to see what is red.
  { x: 0, from: 0, to: WRONG_TAP, rest: 1300, wrong: true },
  { x: 0, from: keyTap(0), to: keyTap(1) },
  { x: 1, from: cellTap(2), to: keyTap(2) },
  { x: 2, from: cellTap(3), to: keyTap(3) },
];

/** The instruction: one short sentence under the demo. */
export const TEXT: DemoText = {
  en: "Match every shape at the edge.",
  vi: "Làm sao cho khớp với mọi hình ở rìa.",
};

type Strip = {
  id: string;
  /** A row of the board; "x" is the note for an empty cell. */
  row: string;
  edge?: { side: Side; s: string };
  /** How many cells the dashed line of sight looks over. */
  over?: number;
  text: DemoText;
};

export const RULES: readonly Strip[] = [
  {
    id: "first",
    row: "..ba",
    edge: { side: "left", s: "b" },
    over: 2,
    text: {
      en: "An edge shape is the first one seen; empty cells block nothing.",
      vi: "Hình ở rìa là hình thấy đầu tiên; ô trống không che.",
    },
  },
  {
    id: "once",
    row: "a.cb",
    text: {
      en: "Each row and column has every shape once; other cells stay empty.",
      vi: "Mỗi hàng, mỗi cột có mỗi hình một lần, còn lại trống.",
    },
  },
  {
    id: "note",
    row: "ax.b",
    text: {
      en: "× is only your note for an empty cell, never needed.",
      vi: "× chỉ là ghi chú cho ô trống, không ghi cũng được.",
    },
  },
];

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["←", "↑", "→", "↓"],
    text: { en: "Move between cells", vi: "Di chuyển giữa các ô" },
  },
  {
    keys: ["1–3"],
    text: {
      en: "Put down a shape, in the keys' order",
      vi: "Đặt hình, theo thứ tự các nút",
    },
  },
  {
    keys: ["0", "X"],
    text: { en: "Mark the cell as empty", vi: "Ghi chú là ô trống" },
  },
  {
    keys: ["Backspace", "Delete"],
    text: { en: "Clear the cell", vi: "Xoá ô" },
  },
];
