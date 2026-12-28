import type { LocaleText } from "../../../core/level.ts";
import type { Color, Rule, Shape } from "../../../core/types/cards-sim.ts";
import type { Translate } from "../../i18n.ts";

// The rules in words, for the board and the guide: whole sentences, as another
// language may not build them from the same parts. Pure: the translate function
// is given, so the guide does not load the i18n runtime.

/** The place of a card, first to fourth. */
const PLACE: readonly LocaleText[] = [
  { en: "first", vi: "thứ nhất" },
  { en: "second", vi: "thứ hai" },
  { en: "third", vi: "thứ ba" },
  { en: "fourth", vi: "thứ tư" },
];

/** The name of a place, first to fourth. */
export const placeName = (i: number, t: Translate) => t(PLACE[i - 1] ?? "");

const CARD: Record<Color, Record<Shape, LocaleText>> = {
  r: {
    o: { en: "red circle", vi: "hình tròn màu đỏ" },
    t: { en: "red triangle", vi: "hình tam giác màu đỏ" },
    s: { en: "red square", vi: "hình vuông màu đỏ" },
  },
  y: {
    o: { en: "yellow circle", vi: "hình tròn màu vàng" },
    t: { en: "yellow triangle", vi: "hình tam giác màu vàng" },
    s: { en: "yellow square", vi: "hình vuông màu vàng" },
  },
  b: {
    o: { en: "blue circle", vi: "hình tròn màu xanh dương" },
    t: { en: "blue triangle", vi: "hình tam giác màu xanh dương" },
    s: { en: "blue square", vi: "hình vuông màu xanh dương" },
  },
};

/** A card's color and shape. */
export const cardName = (c: Color, s: Shape, t: Translate) => t(CARD[c][s]);

/** What the card at a place is. */
const AT: Record<Color | Shape, LocaleText> = {
  r: { en: "The {place} card is red.", vi: "Lá {place} màu đỏ." },
  y: { en: "The {place} card is yellow.", vi: "Lá {place} màu vàng." },
  b: { en: "The {place} card is blue.", vi: "Lá {place} màu xanh dương." },
  o: { en: "The {place} card is a circle.", vi: "Lá {place} là hình tròn." },
  t: {
    en: "The {place} card is a triangle.",
    vi: "Lá {place} là hình tam giác.",
  },
  s: { en: "The {place} card is a square.", vi: "Lá {place} là hình vuông." },
};

/** How many cards are so, none to all four. */
const COUNT: Record<"even" | Color | Shape, readonly LocaleText[]> = {
  even: [
    { en: "No card has an even number.", vi: "Không có lá nào là số chẵn." },
    {
      en: "Exactly one card has an even number.",
      vi: "Có đúng một lá là số chẵn.",
    },
    {
      en: "Exactly two cards have even numbers.",
      vi: "Có đúng hai lá là số chẵn.",
    },
    {
      en: "Exactly three cards have even numbers.",
      vi: "Có đúng ba lá là số chẵn.",
    },
    {
      en: "All four cards have even numbers.",
      vi: "Cả bốn lá đều là số chẵn.",
    },
  ],
  r: [
    { en: "No card is red.", vi: "Không có lá nào màu đỏ." },
    { en: "Exactly one card is red.", vi: "Có đúng một lá màu đỏ." },
    { en: "Exactly two cards are red.", vi: "Có đúng hai lá màu đỏ." },
    { en: "Exactly three cards are red.", vi: "Có đúng ba lá màu đỏ." },
    { en: "All four cards are red.", vi: "Cả bốn lá đều màu đỏ." },
  ],
  y: [
    { en: "No card is yellow.", vi: "Không có lá nào màu vàng." },
    { en: "Exactly one card is yellow.", vi: "Có đúng một lá màu vàng." },
    { en: "Exactly two cards are yellow.", vi: "Có đúng hai lá màu vàng." },
    { en: "Exactly three cards are yellow.", vi: "Có đúng ba lá màu vàng." },
    { en: "All four cards are yellow.", vi: "Cả bốn lá đều màu vàng." },
  ],
  b: [
    { en: "No card is blue.", vi: "Không có lá nào màu xanh dương." },
    { en: "Exactly one card is blue.", vi: "Có đúng một lá màu xanh dương." },
    { en: "Exactly two cards are blue.", vi: "Có đúng hai lá màu xanh dương." },
    {
      en: "Exactly three cards are blue.",
      vi: "Có đúng ba lá màu xanh dương.",
    },
    { en: "All four cards are blue.", vi: "Cả bốn lá đều màu xanh dương." },
  ],
  o: [
    { en: "No card is a circle.", vi: "Không có lá nào là hình tròn." },
    { en: "Exactly one card is a circle.", vi: "Có đúng một lá là hình tròn." },
    {
      en: "Exactly two cards are circles.",
      vi: "Có đúng hai lá là hình tròn.",
    },
    {
      en: "Exactly three cards are circles.",
      vi: "Có đúng ba lá là hình tròn.",
    },
    { en: "All four cards are circles.", vi: "Cả bốn lá đều là hình tròn." },
  ],
  t: [
    { en: "No card is a triangle.", vi: "Không có lá nào là hình tam giác." },
    {
      en: "Exactly one card is a triangle.",
      vi: "Có đúng một lá là hình tam giác.",
    },
    {
      en: "Exactly two cards are triangles.",
      vi: "Có đúng hai lá là hình tam giác.",
    },
    {
      en: "Exactly three cards are triangles.",
      vi: "Có đúng ba lá là hình tam giác.",
    },
    {
      en: "All four cards are triangles.",
      vi: "Cả bốn lá đều là hình tam giác.",
    },
  ],
  s: [
    { en: "No card is a square.", vi: "Không có lá nào là hình vuông." },
    {
      en: "Exactly one card is a square.",
      vi: "Có đúng một lá là hình vuông.",
    },
    {
      en: "Exactly two cards are squares.",
      vi: "Có đúng hai lá là hình vuông.",
    },
    {
      en: "Exactly three cards are squares.",
      vi: "Có đúng ba lá là hình vuông.",
    },
    { en: "All four cards are squares.", vi: "Cả bốn lá đều là hình vuông." },
  ],
};

/** A rule as a sentence. */
export function sentence(rule: Rule, t: Translate): string {
  switch (rule.kind) {
    case "sum":
      return t(
        {
          en: "The four numbers add up to {n}.",
          vi: "Bốn số cộng lại bằng {n}.",
        },
        { n: `${rule.n}` },
      );
    case "span":
      return t(
        {
          en: "The fourth number is {n} more than the first.",
          vi: "Số thứ tư hơn số thứ nhất {n} đơn vị.",
        },
        { n: `${rule.n}` },
      );
    case "at": {
      const place = placeName(rule.i, t);
      return typeof rule.is === "number"
        ? t(
            {
              en: "The {place} card is number {n}.",
              vi: "Lá {place} là số {n}.",
            },
            { place, n: `${rule.is}` },
          )
        : t(AT[rule.is], { place });
    }
    case "count":
      return t(COUNT[rule.of][rule.n] ?? "");
  }
}
