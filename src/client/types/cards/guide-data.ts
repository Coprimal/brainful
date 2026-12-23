import type { DemoText, KeyRow } from "../../help/script.ts";
import type { Card, CardsData, Rule } from "./logic.ts";

// The pure part of the cards guide: a small level the hand plays to the end,
// the rules, each with a strip, and the keys. No DOM, no i18n runtime.

/** The hand taps these cards, by number; they keep every rule. */
export const DEMO: { d: CardsData; taps: readonly number[] } = {
  d: {
    cards: [
      { c: "y", s: "s" },
      { c: "r", s: "o" },
      { c: "b", s: "t" },
      { c: "r", s: "s" },
      { c: "y", s: "o" },
      { c: "b", s: "s" },
      { c: "r", s: "t" },
      { c: "b", s: "o" },
    ],
    rules: [
      { kind: "at", i: 1, is: 2 },
      { kind: "at", i: 2, is: "t" },
      { kind: "at", i: 3, is: "b" },
      { kind: "at", i: 4, is: "o" },
    ],
  },
  taps: [2, 3, 6, 8],
};

/** Four cards that lie in the places, with their numbers. */
export const ROW: readonly { n: number; card: Card }[] = [
  { n: 2, card: { c: "r", s: "o" } },
  { n: 5, card: { c: "b", s: "s" } },
  { n: 6, card: { c: "y", s: "t" } },
  { n: 9, card: { c: "b", s: "o" } },
];

/** What a strip shows: the row with the places that a rule speaks of lit, the
 * three colors, or one card after each tap. */
export type Strip =
  | { kind: "row"; lit: readonly number[]; rule?: Rule }
  | { kind: "colors" }
  | { kind: "taps" };

export const RULES: readonly { text: DemoText; strip: Strip }[] = [
  {
    text: {
      en: "Cards line up from low to high: the first is the lowest.",
      vi: "Các lá xếp từ nhỏ đến lớn: lá thứ nhất nhỏ nhất.",
    },
    strip: { kind: "row", lit: [] },
  },
  {
    text: {
      en: "The third card is yellow.",
      vi: "Lá thứ ba màu vàng.",
    },
    strip: { kind: "row", lit: [3], rule: { kind: "at", i: 3, is: "y" } },
  },
  {
    text: {
      en: "Exactly two cards are blue.",
      vi: "Có đúng hai lá màu xanh dương.",
    },
    strip: {
      kind: "row",
      lit: [2, 4],
      rule: { kind: "count", of: "b", n: 2 },
    },
  },
  {
    text: {
      en: "The four numbers add up to 22.",
      vi: "Bốn số cộng lại bằng 22.",
    },
    strip: { kind: "row", lit: [1, 2, 3, 4], rule: { kind: "sum", n: 22 } },
  },
  {
    text: {
      en: "The fourth number is 7 more than the first.",
      vi: "Số thứ tư hơn số thứ nhất 7 đơn vị.",
    },
    strip: { kind: "row", lit: [1, 4], rule: { kind: "span", n: 7 } },
  },
  {
    text: {
      en: "Red is plain, yellow has dots, blue has stripes.",
      vi: "Đỏ thì trơn, vàng có chấm, xanh dương có sọc.",
    },
    strip: { kind: "colors" },
  },
  {
    text: {
      en: "Tap to pick, again to cross out, again to clear.",
      vi: "Chạm để chọn, chạm nữa để gạch bỏ, chạm nữa để xoá.",
    },
    strip: { kind: "taps" },
  },
];

/** The instruction. */
export const TEXT: DemoText = {
  en: "Tap four cards, from low to high, that keep every rule.",
  vi: "Chạm bốn lá, xếp từ nhỏ đến lớn, đúng mọi luật.",
};

/** Keyboard play, for How to play on computers (keys as on the caps). */
export const KEYS: readonly KeyRow[] = [
  {
    keys: ["←", "↑", "→", "↓"],
    text: { en: "Go through the cards", vi: "Chuyển giữa các lá bài" },
  },
  {
    keys: ["Space", "Enter"],
    text: {
      en: "Pick, cross out, then clear",
      vi: "Chọn, gạch bỏ, rồi xoá",
    },
  },
  {
    keys: ["X"],
    text: { en: "Cross a card out", vi: "Gạch bỏ một lá" },
  },
  {
    keys: ["Backspace"],
    text: { en: "Take the last step back", vi: "Lùi lại một bước" },
  },
];
