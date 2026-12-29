import type { LocaleText } from "../../../core/level.ts";
import type { Rule } from "../../../core/types/sequence-solve.ts";
import type { Translate } from "../../i18n.ts";

// The rules in words, for the hint and the solution. Pure: the translate
// function is given.

/** A step as it stands under the numbers: "+3", "−5". */
export const stepText = (n: number): string => (n < 0 ? `−${-n}` : `+${n}`);

/** What a rule does with a number: `n` without its sign goes with it. */
type Words = Record<"less" | "same" | "more", LocaleText>;

/** "add 3", "take away 5". */
const STEP: Words = {
  less: { en: "take away {n}", vi: "trừ {n}" },
  same: { en: "stay the same", vi: "giữ nguyên" },
  more: { en: "add {n}", vi: "cộng {n}" },
};

/** What one of two mixed rows does. */
const DOES: Words = {
  less: { en: "takes away {n}", vi: "trừ {n}" },
  same: { en: "stays the same", vi: "giữ nguyên" },
  more: { en: "adds {n}", vi: "cộng {n}" },
};

/** Steps that change by `by`, the first and the last of them given. */
function growText(by: number, first: number, last: number): LocaleText {
  if (first * last <= 0)
    return by > 0
      ? {
          en: "each step is {n} more than the one before",
          vi: "mỗi bước hơn bước trước {n}",
        }
      : {
          en: "each step is {n} less than the one before",
          vi: "mỗi bước kém bước trước {n}",
        };
  if (first > 0)
    return by > 0
      ? {
          en: "each step adds {n} more than the one before",
          vi: "mỗi bước cộng nhiều hơn bước trước {n}",
        }
      : {
          en: "each step adds {n} less than the one before",
          vi: "mỗi bước cộng ít hơn bước trước {n}",
        };
  return by < 0
    ? {
        en: "each step takes away {n} more than the one before",
        vi: "mỗi bước trừ nhiều hơn bước trước {n}",
      }
    : {
        en: "each step takes away {n} less than the one before",
        vi: "mỗi bước trừ ít hơn bước trước {n}",
      };
}

function textOf({ kind, n }: Rule, t: Translate): string {
  const [a = 0, b = 0, c = 0] = n;
  const say = (of: Words, by: number) =>
    t(of[by < 0 ? "less" : by > 0 ? "more" : "same"], { n: `${Math.abs(by)}` });
  const step = (by: number) => say(STEP, by);
  const does = (by: number) => say(DOES, by);
  const times = (f: number) =>
    t(
      f < 0
        ? { en: "divide by {n}", vi: "chia {n}" }
        : { en: "multiply by {n}", vi: "nhân {n}" },
      { n: `${Math.abs(f)}` },
    );
  const each = (a: string) =>
    t({ en: "{a} each time", vi: "mỗi lần {a}" }, { a });
  const inTurn = (a: string, b: string) =>
    t({ en: "{a}, then {b}, in turn", vi: "lần lượt {a} rồi {b}" }, { a, b });
  switch (kind) {
    case "add":
      return each(step(a));
    case "times":
      return each(times(a));
    case "grow":
      return t(growText(a, b, c), { n: `${Math.abs(a)}` });
    case "turns":
      return inTurn(step(a), step(b));
    case "turns3":
      return t(
        {
          en: "{a}, {b}, {c}, over and over",
          vi: "{a}, {b}, {c}, rồi lặp lại",
        },
        { a: step(a), b: step(b), c: step(c) },
      );
    case "sum":
      return t({
        en: "each number is the sum of the two before it",
        vi: "mỗi số là tổng của hai số đứng trước",
      });
    case "timesAdd":
      return t(
        { en: "{a}, then {b}, every time", vi: "mỗi lần {a} rồi {b}" },
        { a: times(a), b: step(b) },
      );
    case "stepsTimes":
      return t(
        a < 0
          ? {
              en: "each step is the one before divided by {n}",
              vi: "mỗi bước bằng bước trước chia {n}",
            }
          : {
              en: "each step is {n} times the one before",
              vi: "mỗi bước gấp {n} lần bước trước",
            },
        { n: `${Math.abs(a)}` },
      );
    case "timesTurns":
      return c === 0 ? inTurn(times(a), step(b)) : inTurn(step(b), times(a));
    case "mixed":
      return t(
        {
          en: "two rows mixed: one {a}, the other {b}",
          vi: "hai dãy xen kẽ: một dãy {a}, dãy kia {b}",
        },
        { a: does(a), b: does(b) },
      );
  }
}

/** "Add 3 each time." */
export function ruleText(rule: Rule, t: Translate): string {
  const text = textOf(rule, t);
  return t(
    { en: "{rule}.", vi: "{rule}." },
    { rule: `${text.charAt(0).toUpperCase()}${text.slice(1)}` },
  );
}

/** How a check that failed went. */
export const rightText = (n: number, all: number, t: Translate): string =>
  t(
    { en: "{n} of {all} right", vi: "Đúng {n}/{all} dãy" },
    { n: `${n}`, all: `${all}` },
  );
