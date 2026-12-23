import {
  type Card,
  type CardsData,
  check,
  holds,
  PICKED,
  type Rule,
} from "../../../core/types/cards-sim.ts";
import { solutions } from "../../../core/types/cards-solve.ts";

// The pure part of the cards board: what a tap does to a card, which rules are
// broken, and the hint. A board is solved when the core's `check` says so, so
// the view and verify agree. No DOM, no i18n.

export { type Card, type CardsData, PICKED, type Rule };

/** What the player did with a card: nothing, picked it, crossed it out. */
export type Mark = "" | "pick" | "out";
/** One mark per card, in the order of the cards. */
export type Marks = readonly Mark[];

/** Cards in a row of the board. */
export const COLS = 4;

export const startOf = (d: CardsData): Marks => d.cards.map(() => "");

/** The numbers of the picked cards, from low to high. */
export const pickOf = (marks: Marks): number[] =>
  marks.flatMap((mark, i) => (mark === "pick" ? [i + 1] : []));

/** Card `n` with another mark. */
export const mark = (marks: Marks, n: number, to: Mark): Marks =>
  marks.map((m, i) => (i === n - 1 ? to : m));

/** A tap on card `n`: picked, then crossed out, then blank again; or `full`
 * when it would be a fifth card. */
export function tap(marks: Marks, n: number): Marks | "full" {
  const now = marks[n - 1];
  if (now === "pick") return mark(marks, n, "out");
  if (now === "out") return mark(marks, n, "");
  return pickOf(marks).length < PICKED ? mark(marks, n, "pick") : "full";
}

/** Crosses card `n` out, or takes the cross away. */
export const cross = (marks: Marks, n: number): Marks =>
  mark(marks, n, marks[n - 1] === "out" ? "" : "out");

/** The rules that four picked cards break, by index; with fewer cards no rule
 * is judged. */
export function brokenRules(d: CardsData, marks: Marks): number[] {
  const pick = pickOf(marks);
  if (pick.length < PICKED) return [];
  return d.rules.flatMap((rule, i) => (holds(d.cards, rule, pick) ? [] : [i]));
}

export function submissionOf(d: CardsData, marks: Marks) {
  const pick = pickOf(marks);
  return check(d, pick).ok ? { pick } : null;
}

/** A review's board, only when verify accepts it; else the start. */
export function reviewMarks(d: CardsData, submission: unknown): Marks {
  const pick = (submission as { pick?: unknown } | null)?.pick;
  const start = startOf(d);
  if (!Array.isArray(pick) || !check(d, pick).ok) return start;
  return pick.reduce<Marks>((marks, n) => mark(marks, n, "pick"), start);
}

/** `back` took a wrong card back, `clear` took a wrong cross away, `pick`
 * picked the next right card. */
export type Hint = { kind: "back" | "clear" | "pick"; n: number; marks: Marks };

/** The next step from any board, or null when the level has no answer. */
export function nextHint(d: CardsData, marks: Marks): Hint | null {
  const answer = solutions(d, 1)[0];
  if (!answer) return null;
  const pick = pickOf(marks);
  const wrong = pick.find((n) => !answer.includes(n));
  if (wrong) return { kind: "back", n: wrong, marks: mark(marks, wrong, "") };
  const lost = answer.find((n) => marks[n - 1] === "out");
  if (lost) return { kind: "clear", n: lost, marks: mark(marks, lost, "") };
  const next = answer.find((n) => !pick.includes(n));
  if (!next) return null;
  return { kind: "pick", n: next, marks: mark(marks, next, "pick") };
}
