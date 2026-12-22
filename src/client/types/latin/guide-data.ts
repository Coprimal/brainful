import type { Sign } from "../../../core/types/latin-sim.ts";
import type { DemoText, KeyRow } from "../../help/script.ts";
import type { Band } from "../../help/tap.ts";
import type { Locale } from "../../i18n";

// The pure part of the latin guide: a made-up 4 x 4 board (not a level),
// solved but for four cells. The hand fills the two cells that a sign decides
// between, then the last cell of a row and of a column. No DOM, no i18n runtime.

export type Unit = "row" | "col" | "sign";

/** The board, row by row; "." is empty. */
export const BOARD = ["2341", "4123", ".2.4", ".4.2"] as const;

/** The first two are true from the start; the last one decides. */
export const SIGNS: readonly Sign[] = [
  { x: 2, y: 0, side: "r", kind: ">" },
  { x: 1, y: 1, side: "r", kind: "<" },
  { x: 0, y: 2, side: "d", kind: "<" },
];

type Fill = { x: number; y: number; d: string; unit: Unit };

/** The digits put down, in order, and what decides each one. */
export const FILLS: readonly Fill[] = [
  { x: 0, y: 2, d: "1", unit: "sign" },
  { x: 0, y: 3, d: "3", unit: "sign" },
  { x: 2, y: 2, d: "3", unit: "row" },
  { x: 2, y: 3, d: "1", unit: "col" },
];

/** Tap targets in order: cell, key, cell, key ... */
export const TAPS = FILLS.flatMap((f) => [`c${f.x}${f.y}`, `k${f.d}`]);

/** What lights up while the fills `from` to `to` are made. */
export const LIT: readonly { unit: Unit; from: number; to: number }[] = [
  { unit: "sign", from: 0, to: 1 },
  { unit: "row", from: 2, to: 2 },
  { unit: "col", from: 3, to: 3 },
];

export const BANDS: readonly Band[] = LIT.map(({ from, to }) => ({
  from: 2 * from,
  to: 2 * to + 1,
}));

/** The small tag shown with each band. */
export const UNIT_LABEL: Record<Locale, Record<Unit, string>> = {
  en: { row: "Row", col: "Column", sign: "Sign" },
  vi: { row: "Hàng", col: "Cột", sign: "Dấu" },
};

/** The instruction: one short sentence under the demo. */
export const TEXT: DemoText = {
  en: "Every row and column holds each number once.",
  vi: "Mỗi hàng, mỗi cột có đủ các số.",
};

/** How to read a sign, each with the two numbers beside it. */
export const READ: readonly { row: string; kind: ">" | "<"; text: DemoText }[] =
  [
    {
      row: "31",
      kind: ">",
      text: {
        en: "3 is larger than 1: the open side faces the larger number.",
        vi: "3 lớn hơn 1: phía mở quay về số lớn.",
      },
    },
    {
      row: "24",
      kind: "<",
      text: {
        en: "2 is smaller than 4: the tip points at the smaller number.",
        vi: "2 bé hơn 4: đầu nhọn chỉ vào số bé.",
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
    keys: ["1–6"],
    text: {
      en: "Write a number, up to the board's size",
      vi: "Điền số, không quá cỡ bảng",
    },
  },
  {
    keys: ["Backspace", "Delete", "0"],
    text: { en: "Clear the cell", vi: "Xoá ô" },
  },
];
