import {
  type AnswerData,
  isAnswer,
  isLetter,
  MAX_ANSWER,
  tokensOf,
} from "../../../core/types/answer-sim.ts";
import { lettersInOrder } from "../../../core/types/answer-solve.ts";

// The pure part of the "answer" board: typing the number, the next hint, and
// where the signs of the lines stand. No DOM, no i18n.

export type { AnswerData };

/** The field with one more digit; the same text when it takes no more. */
export function type(digits: string, d: number): string {
  if (digits.length >= MAX_ANSWER) return digits;
  return digits === "" && d === 0 ? digits : digits + d;
}

/** A shape's letter and its number. */
export type Known = readonly [string, number];
/** What a hint shows: one more shape's number, or one more digit. */
export type Hint = { shape: Known } | { digits: string };

/** The numbers of all the shapes, in an order a player could find them. */
export const shapesOf = (d: AnswerData): readonly Known[] => lettersInOrder(d);

/** First the shapes one by one, then the digits from the left: what is typed
 * wrong goes. */
export function nextHint(
  d: AnswerData,
  shapes: readonly Known[],
  shown: number,
  digits: string,
): Hint {
  const shape = shapes[shown];
  if (shape) return { shape };
  let right = 0;
  while (right < digits.length && digits[right] === d.answer[right]) right++;
  return { digits: d.answer.slice(0, right + 1) };
}

/** A review's number, only when it is the right one; else none. */
export function reviewDigits(d: AnswerData, submission: unknown): string {
  const typed = (submission as { answer?: unknown } | null)?.answer;
  return typeof typed === "string" && isAnswer(d, typed) ? d.answer : "";
}

// ---- The picture: every "=" in one column, in units of one row's text ----

export const ROW = 1.2;
/** The field takes four digits at full size, so its width says nothing. */
export const FIELD = 1.9;
const EDGE = 0.45;

export type Item = { token: string; x: number };
export type Layout = { rows: Item[][]; w: number; h: number };

function widthOf(token: string): number {
  if (isLetter(token)) return 0.86;
  if (token === "?") return FIELD;
  if (token === "(" || token === ")") return 0.3;
  if (token === "=") return 0.8;
  return /^\d/.test(token) ? 0.16 + 0.32 * token.length : 0.62;
}
const total = (tokens: readonly string[]) =>
  tokens.reduce((sum, t) => sum + widthOf(t), 0);

export function layoutOf(lines: readonly string[]): Layout {
  const all = lines.map(tokensOf);
  const cut = (row: string[]) => row.indexOf("=");
  const left = Math.max(...all.map((row) => total(row.slice(0, cut(row)))));
  const right = Math.max(...all.map((row) => total(row.slice(cut(row)))));
  const rows = all.map((row) => {
    let x = EDGE + left - total(row.slice(0, cut(row)));
    return row.map((token) => {
      const w = widthOf(token);
      x += w;
      return { token, x: x - w / 2 };
    });
  });
  return { rows, w: left + right + 2 * EDGE, h: lines.length * ROW };
}
