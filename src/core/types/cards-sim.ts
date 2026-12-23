import type { VerifyResult } from "./common.ts";

// The cards' rules without zod (Four Cards), for `cards.ts` (after its schema
// parse), the search in `cards-solve.ts` and the client's view, whose lazy
// chunk must not carry zod: a level, whether a rule holds, and the check.
//
// A level is a few cards, numbered from 1 in the order of the list, each with
// a color and a shape, and a few rules. Four cards are picked; they line up
// from the lowest number to the highest, and every rule must be true of them.

export const COLORS = ["r", "y", "b"] as const;
/** Circle, triangle, square. */
export const SHAPES = ["o", "t", "s"] as const;
export type Color = (typeof COLORS)[number];
export type Shape = (typeof SHAPES)[number];
export type Card = { c: Color; s: Shape };

export type Rule =
  /** The four numbers add up to `n`. */
  | { kind: "sum"; n: number }
  /** The fourth number is `n` more than the first. */
  | { kind: "span"; n: number }
  /** Exactly `n` cards have this color or shape, or an even number. */
  | { kind: "count"; of: Color | Shape | "even"; n: number }
  /** The `i`th card (1 to 4) has this color, shape or number. */
  | { kind: "at"; i: number; is: Color | Shape | number };

/** A level's `data` once it has passed `cards.ts`'s schema. */
export type CardsData = { cards: Card[]; rules: Rule[] };
/** The numbers of the picked cards, rising. */
export type Pick = readonly number[];

/** Cards of a level: rows of four. */
export const SIZES: readonly number[] = [8, 12, 16];
export const MAX_CARDS = 16;
export const PICKED = 4;
export const MIN_RULES = 3;
export const MAX_RULES = 6;
/** The highest sum: 13 + 14 + 15 + 16. */
export const MAX_SUM = 58;

/** Whether card `n` has a color, a shape, an even number or this number. */
export function has(
  cards: readonly Card[],
  n: number,
  what: Color | Shape | "even" | number,
): boolean {
  if (typeof what === "number") return n === what;
  if (what === "even") return n % 2 === 0;
  const card = cards[n - 1];
  return card?.c === what || card?.s === what;
}

/** Whether a rule is true of four cards, given from low to high. */
export function holds(cards: readonly Card[], rule: Rule, pick: Pick): boolean {
  switch (rule.kind) {
    case "sum":
      return pick.reduce((sum, n) => sum + n, 0) === rule.n;
    case "span":
      return (pick[PICKED - 1] ?? 0) - (pick[0] ?? 0) === rule.n;
    case "count":
      return pick.filter((n) => has(cards, n, rule.of)).length === rule.n;
    case "at":
      return has(cards, pick[rule.i - 1] ?? 0, rule.is);
  }
}

const isInt = (n: unknown, min: number, max: number): boolean =>
  Number.isInteger(n) && (n as number) >= min && (n as number) <= max;
const isLook = (x: unknown): boolean =>
  (COLORS as readonly unknown[]).includes(x) ||
  (SHAPES as readonly unknown[]).includes(x);

function ruleOk(rule: unknown, cards: number): boolean {
  if (typeof rule !== "object" || rule === null) return false;
  const r = rule as Record<string, unknown>;
  switch (r.kind) {
    case "sum":
      return isInt(r.n, 10, 4 * cards - 6);
    case "span":
      return isInt(r.n, PICKED - 1, cards - 1);
    case "count":
      return (isLook(r.of) || r.of === "even") && isInt(r.n, 0, PICKED);
    case "at":
      return isInt(r.i, 1, PICKED) && (isLook(r.is) || isInt(r.is, 1, cards));
    default:
      return false;
  }
}

/**
 * Why `data` is not a playable level, or null when it is. Whether four cards
 * keep every rule takes a search, which is not run at verify. Never throws.
 */
export function levelProblem(data: unknown): string | null {
  if (typeof data !== "object" || data === null || Array.isArray(data))
    return "not-an-object";
  const { cards, rules } = data as Record<string, unknown>;
  if (!Array.isArray(cards) || !SIZES.includes(cards.length))
    return "card-count";
  const cardOk = (card: unknown) => {
    const { c, s } = (card ?? {}) as Record<string, unknown>;
    return (
      (COLORS as readonly unknown[]).includes(c) &&
      (SHAPES as readonly unknown[]).includes(s)
    );
  };
  if (!cards.every(cardOk)) return "bad-card";
  if (
    !Array.isArray(rules) ||
    rules.length < MIN_RULES ||
    rules.length > MAX_RULES
  )
    return "rule-count";
  if (!rules.every((rule) => ruleOk(rule, cards.length))) return "bad-rule";
  const keys = (rules as Rule[]).map((r) =>
    r.kind === "count"
      ? `count ${r.of}`
      : r.kind === "at"
        ? `at ${r.i} ${r.is}`
        : r.kind,
  );
  if (new Set(keys).size < keys.length) return "rule-twice";
  return null;
}

/** Whether four cards, from low to high, keep every rule. */
export function check(d: CardsData, pick: Pick): VerifyResult {
  if (pick.length !== PICKED) return { ok: false, reason: "not-four" };
  if (!pick.every((n) => isInt(n, 1, d.cards.length)))
    return { ok: false, reason: "no-card" };
  if (pick.some((n, i) => i > 0 && n <= (pick[i - 1] ?? 0)))
    return { ok: false, reason: "not-rising" };
  return d.rules.every((rule) => holds(d.cards, rule, pick))
    ? { ok: true }
    : { ok: false, reason: "rule-broken" };
}
