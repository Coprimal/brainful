import type { LocaleText } from "../../../core/level.ts";
import type { Rule } from "../../../core/types/sequence-solve.ts";

// The rules in words, for the hint and the solution. Pure: the locale is
// given.

type Locale = keyof LocaleText;

/** A step as it stands under the numbers: "+3", "−5". */
export const stepText = (n: number): string => (n < 0 ? `−${-n}` : `+${n}`);

/** "add 3", "take away 5". */
const step = (n: number): LocaleText => {
  if (n === 0) return { en: "stay the same", vi: "giữ nguyên" };
  return n < 0
    ? { en: `take away ${-n}`, vi: `trừ ${-n}` }
    : { en: `add ${n}`, vi: `cộng ${n}` };
};

/** What one of two mixed rows does. */
const does = (n: number): LocaleText => {
  if (n === 0) return { en: "stays the same", vi: "giữ nguyên" };
  return n < 0
    ? { en: `takes away ${-n}`, vi: `trừ ${-n}` }
    : { en: `adds ${n}`, vi: `cộng ${n}` };
};

const times = (f: number): LocaleText =>
  f < 0
    ? { en: `divide by ${-f}`, vi: `chia ${-f}` }
    : { en: `multiply by ${f}`, vi: `nhân ${f}` };

/** Steps that change by `by`, the first and the last of them given. */
function growText(by: number, first: number, last: number): LocaleText {
  const n = Math.abs(by);
  if (first * last <= 0)
    return by > 0
      ? {
          en: `each step is ${n} more than the one before`,
          vi: `mỗi bước hơn bước trước ${n}`,
        }
      : {
          en: `each step is ${n} less than the one before`,
          vi: `mỗi bước kém bước trước ${n}`,
        };
  const more = by > 0 === first > 0;
  const [en, vi] = first > 0 ? ["adds", "cộng"] : ["takes away", "trừ"];
  return {
    en: `each step ${en} ${n} ${more ? "more" : "less"} than the one before`,
    vi: `mỗi bước ${vi} ${more ? "nhiều" : "ít"} hơn bước trước ${n}`,
  };
}

function textOf({ kind, n }: Rule): LocaleText {
  const [a = 0, b = 0, c = 0] = n;
  switch (kind) {
    case "add":
      return { en: `${step(a).en} each time`, vi: `mỗi lần ${step(a).vi}` };
    case "times":
      return { en: `${times(a).en} each time`, vi: `mỗi lần ${times(a).vi}` };
    case "grow":
      return growText(a, b, c);
    case "turns":
      return {
        en: `${step(a).en}, then ${step(b).en}, in turn`,
        vi: `lần lượt ${step(a).vi} rồi ${step(b).vi}`,
      };
    case "turns3":
      return {
        en: `${step(a).en}, ${step(b).en}, ${step(c).en}, over and over`,
        vi: `${step(a).vi}, ${step(b).vi}, ${step(c).vi}, rồi lặp lại`,
      };
    case "sum":
      return {
        en: "each number is the sum of the two before it",
        vi: "mỗi số là tổng của hai số đứng trước",
      };
    case "timesAdd":
      return {
        en: `${times(a).en}, then ${step(b).en}, every time`,
        vi: `mỗi lần ${times(a).vi} rồi ${step(b).vi}`,
      };
    case "stepsTimes":
      return a < 0
        ? {
            en: `each step is the one before divided by ${-a}`,
            vi: `mỗi bước bằng bước trước chia ${-a}`,
          }
        : {
            en: `each step is ${a} times the one before`,
            vi: `mỗi bước gấp ${a} lần bước trước`,
          };
    case "timesTurns": {
      const [one, two] = c === 0 ? [times(a), step(b)] : [step(b), times(a)];
      return {
        en: `${one.en}, then ${two.en}, in turn`,
        vi: `lần lượt ${one.vi} rồi ${two.vi}`,
      };
    }
    case "mixed":
      return {
        en: `two rows mixed: one ${does(a).en}, the other ${does(b).en}`,
        vi: `hai dãy xen kẽ: một dãy ${does(a).vi}, dãy kia ${does(b).vi}`,
      };
  }
}

/** "Add 3 each time." */
export function ruleText(rule: Rule, locale: Locale): string {
  const text = textOf(rule)[locale];
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
}

/** How a check that failed went. */
export const rightText = (n: number, all: number, locale: Locale): string =>
  locale === "vi" ? `Đúng ${n}/${all} dãy` : `${n} of ${all} right`;
