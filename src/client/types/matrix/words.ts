import type { LocaleText } from "../../../core/level.ts";
import type { Figure, Picture, Shape } from "../../../core/types/matrix-sim.ts";
import type {
  Axis,
  Kind,
  Prop,
  Rule,
} from "../../../core/types/matrix-solve.ts";

// The rules in words, for the hint and the solution, and the pictures in
// words, for screen readers. Pure: the locale is given.

type Locale = keyof LocaleText;

const AXIS: Record<Axis, LocaleText> = {
  rows: { en: "In each row", vi: "Ở mỗi hàng" },
  cols: { en: "In each column", vi: "Ở mỗi cột" },
};

const SAME: Record<Prop, LocaleText> = {
  shape: { en: "the shape stays the same", vi: "hình dạng giữ nguyên" },
  fill: { en: "the filling stays the same", vi: "phần tô giữ nguyên" },
  size: { en: "the size stays the same", vi: "kích cỡ giữ nguyên" },
  count: { en: "the number stays the same", vi: "số lượng giữ nguyên" },
  turn: { en: "the direction stays the same", vi: "hướng giữ nguyên" },
  dots: { en: "the dots stay the same", vi: "các chấm giữ nguyên" },
};

const EACH: Record<Prop, LocaleText> = {
  shape: {
    en: "the same three shapes, in any order",
    vi: "luôn là cùng ba hình dạng, khác thứ tự",
  },
  fill: {
    en: "the same three fillings, in any order",
    vi: "luôn là cùng ba kiểu tô, khác thứ tự",
  },
  size: {
    en: "the same three sizes, in any order",
    vi: "luôn là cùng ba kích cỡ, khác thứ tự",
  },
  count: {
    en: "the same three numbers, in any order",
    vi: "luôn là cùng ba số lượng, khác thứ tự",
  },
  turn: {
    en: "the same three directions, in any order",
    vi: "luôn là cùng ba hướng, khác thứ tự",
  },
  dots: {
    en: "the same three pictures, in any order",
    vi: "luôn là cùng ba hình, khác thứ tự",
  },
};

const THIRD: Record<Exclude<Kind, "same" | "step" | "each">, LocaleText> = {
  plus: {
    en: "the third has as many as the first two together",
    vi: "ô thứ ba có số hình bằng hai ô đầu cộng lại",
  },
  minus: {
    en: "the third has the difference of the first two",
    vi: "ô thứ ba có số hình bằng hiệu của hai ô đầu",
  },
  or: {
    en: "the third has every dot of the first two",
    vi: "ô thứ ba có mọi chấm của hai ô đầu",
  },
  and: {
    en: "the third has the dots that both others have",
    vi: "ô thứ ba có các chấm mà cả hai ô đầu đều có",
  },
  xor: {
    en: "the third has the dots that only one of the others has",
    vi: "ô thứ ba có các chấm mà chỉ một trong hai ô đầu có",
  },
  first: {
    en: "the third is the first without the dots of the second",
    vi: "ô thứ ba là ô thứ nhất bỏ đi các chấm của ô thứ hai",
  },
  second: {
    en: "the third is the second without the dots of the first",
    vi: "ô thứ ba là ô thứ hai bỏ đi các chấm của ô thứ nhất",
  },
};

function stepText(prop: Prop, by: number): LocaleText {
  const up = by > 0;
  const n = Math.abs(by);
  if (prop === "fill")
    return up
      ? { en: "the filling grows", vi: "phần tô tăng dần" }
      : { en: "the filling shrinks", vi: "phần tô giảm dần" };
  if (prop === "size")
    return up
      ? { en: "the figures get larger", vi: "hình to dần" }
      : { en: "the figures get smaller", vi: "hình nhỏ dần" };
  if (prop === "count")
    return up
      ? { en: `${n} more each time`, vi: `mỗi lần thêm ${n} hình` }
      : { en: `${n} fewer each time`, vi: `mỗi lần bớt ${n} hình` };
  if (by === 4)
    return {
      en: "the arrow turns halfway round each time",
      vi: "mũi tên quay ngược lại mỗi lần",
    };
  const deg = (by < 4 ? by : 8 - by) * 45;
  return by < 4
    ? {
        en: `the arrow turns ${deg}° clockwise each time`,
        vi: `mỗi lần mũi tên xoay ${deg}° theo chiều kim đồng hồ`,
      }
    : {
        en: `the arrow turns ${deg}° counterclockwise each time`,
        vi: `mỗi lần mũi tên xoay ${deg}° ngược chiều kim đồng hồ`,
      };
}

/** How a check that failed went. */
export const rightText = (n: number, all: number, locale: Locale): string =>
  locale === "vi" ? `Đúng ${n}/${all} câu` : `${n} of ${all} right`;

/** "In each row, the filling grows." */
export function ruleText(rule: Rule, locale: Locale): string {
  const { prop, axis, kind, by = 0 } = rule;
  const what =
    kind === "same"
      ? SAME[prop]
      : kind === "each"
        ? EACH[prop]
        : kind === "step"
          ? stepText(prop, by)
          : THIRD[kind];
  return `${AXIS[axis][locale]}, ${what[locale]}.`;
}

const SHAPE: Record<Shape, LocaleText> = {
  circle: { en: "circle", vi: "hình tròn" },
  square: { en: "square", vi: "hình vuông" },
  triangle: { en: "triangle", vi: "hình tam giác" },
  diamond: { en: "diamond", vi: "hình thoi" },
  star: { en: "star", vi: "ngôi sao" },
  arrow: { en: "arrow", vi: "mũi tên" },
};
const FILL: readonly LocaleText[] = [
  { en: "empty", vi: "rỗng" },
  { en: "half filled", vi: "tô một nửa" },
  { en: "full", vi: "tô kín" },
];
const SIZE: readonly LocaleText[] = [
  { en: "small", vi: "nhỏ" },
  { en: "medium", vi: "vừa" },
  { en: "large", vi: "to" },
];
const TURN: readonly LocaleText[] = [
  { en: "pointing up", vi: "chỉ lên" },
  { en: "pointing up right", vi: "chỉ lên bên phải" },
  { en: "pointing right", vi: "chỉ sang phải" },
  { en: "pointing down right", vi: "chỉ xuống bên phải" },
  { en: "pointing down", vi: "chỉ xuống" },
  { en: "pointing down left", vi: "chỉ xuống bên trái" },
  { en: "pointing left", vi: "chỉ sang trái" },
  { en: "pointing up left", vi: "chỉ lên bên trái" },
];

const figureText = (p: Figure, locale: Locale): string =>
  [
    `${p.count === undefined ? "" : `${p.count} × `}${SHAPE[p.shape][locale]}`,
    p.size !== undefined && SIZE[p.size]?.[locale],
    p.fill !== undefined && FILL[p.fill]?.[locale],
    p.turn !== undefined && TURN[p.turn]?.[locale],
  ]
    .filter(Boolean)
    .join(", ");

/** A picture for screen readers: "triangle, half filled". */
export function pictureText(p: Picture, locale: Locale): string {
  if (typeof p !== "string") return figureText(p, locale);
  const on = [...p].flatMap((c, i) => (c === "*" ? [i + 1] : [])).join(", ");
  if (locale === "vi")
    return on ? `chấm được tô: ${on}` : "không chấm nào được tô";
  return on ? `filled dots: ${on}` : "no dot filled";
}
