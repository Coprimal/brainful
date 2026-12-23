import type { Color, Rule, Shape } from "../../../core/types/cards-sim.ts";
import type { Locale } from "../../i18n.ts";

// The rules in words, for the board and the guide. Pure: only the locale's
// type is imported, so the guide does not load the i18n runtime.

type Words = {
  colors: Record<Color, string>;
  shape: Record<Shape, string>;
  /** First to fourth. */
  nth: readonly string[];
};

const EN: Words = {
  colors: { r: "red", y: "yellow", b: "blue" },
  shape: { o: "circle", t: "triangle", s: "square" },
  nth: ["first", "second", "third", "fourth"],
};
const VI: Words = {
  colors: { r: "đỏ", y: "vàng", b: "xanh dương" },
  shape: { o: "tròn", t: "tam giác", s: "vuông" },
  nth: ["nhất", "hai", "ba", "tư"],
};

const isColor = (x: Color | Shape): x is Color => Object.hasOwn(EN.colors, x);

/** The name of a place, first to fourth. */
export const placeName = (i: number, locale: Locale) =>
  locale === "vi" ? `thứ ${VI.nth[i - 1]}` : (EN.nth[i - 1] ?? "");

/** A card's color and shape. */
export const cardName = (c: Color, s: Shape, locale: Locale) =>
  locale === "vi"
    ? `hình ${VI.shape[s]} màu ${VI.colors[c]}`
    : `${EN.colors[c]} ${EN.shape[s]}`;

function inEnglish(rule: Rule): string {
  switch (rule.kind) {
    case "sum":
      return `The four numbers add up to ${rule.n}.`;
    case "span":
      return `The fourth number is ${rule.n} more than the first.`;
    case "at": {
      const card = `The ${placeName(rule.i, "en")} card is`;
      if (typeof rule.is === "number") return `${card} number ${rule.is}.`;
      if (isColor(rule.is)) return `${card} ${EN.colors[rule.is]}.`;
      return `${card} a ${EN.shape[rule.is]}.`;
    }
    case "count": {
      const { of, n } = rule;
      const who = [
        "No card",
        "Exactly one card",
        "Exactly two cards",
        "Exactly three cards",
        "All four cards",
      ][n];
      const one = n < 2;
      if (of === "even")
        return `${who} ${one ? "has an even number" : "have even numbers"}.`;
      if (isColor(of)) return `${who} ${one ? "is" : "are"} ${EN.colors[of]}.`;
      return `${who} ${one ? `is a ${EN.shape[of]}` : `are ${EN.shape[of]}s`}.`;
    }
  }
}

function inVietnamese(rule: Rule): string {
  switch (rule.kind) {
    case "sum":
      return `Bốn số cộng lại bằng ${rule.n}.`;
    case "span":
      return `Số thứ tư hơn số thứ nhất ${rule.n} đơn vị.`;
    case "at": {
      const card = `Lá ${placeName(rule.i, "vi")}`;
      if (typeof rule.is === "number") return `${card} là số ${rule.is}.`;
      if (isColor(rule.is)) return `${card} màu ${VI.colors[rule.is]}.`;
      return `${card} là hình ${VI.shape[rule.is]}.`;
    }
    case "count": {
      const { of, n } = rule;
      const what =
        of === "even"
          ? "là số chẵn"
          : isColor(of)
            ? `màu ${VI.colors[of]}`
            : `là hình ${VI.shape[of]}`;
      if (n === 0) return `Không có lá nào ${what}.`;
      if (n === 4) return `Cả bốn lá đều ${what}.`;
      return `Có đúng ${["", "một", "hai", "ba"][n]} lá ${what}.`;
    }
  }
}

/** A rule as a sentence. */
export const sentence = (rule: Rule, locale: Locale) =>
  locale === "vi" ? inVietnamese(rule) : inEnglish(rule);
