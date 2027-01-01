// Makes boards of Four Cards: four cards are picked first, rules that are true
// of them are added until they are the only four, and rules that are not needed
// are taken away again.
import { canonical } from "../../src/core/canonical.ts";
import type { Ranked } from "../../src/core/level.ts";
import { type CardsData, direct, unique } from "../../src/core/types/cards.ts";
import {
  COLORS,
  has,
  SHAPES as LOOKS,
  PICKED,
  type Rule,
} from "../../src/core/types/cards-sim.ts";
import { lookedAt, solutions } from "../../src/core/types/cards-solve.ts";
import { relabel, shuffler } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";

type Range = readonly [least: number, most: number];

/** What the boards of an aim are like. */
type Shape = {
  cards: number;
  /** How many rules of each kind. */
  at: Range;
  count: Range;
  rules: number;
};

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  easy: {
    cards: 8,
    rules: 4,
    at: [4, 4],
    count: [0, 0],
  },
  medium: {
    cards: 8,
    rules: 4,
    at: [2, 2],
    count: [1, 1],
  },
  hard: {
    cards: 16,
    rules: 6,
    at: [0, 1],
    count: [2, 5],
  },
};

const PLACES = [1, 2, 3, 4];
/** The most sets that one rule at a time may leave: a few cases, not all. */
const MOST_SETS = 300;
/** Decks drawn in one try: few of 16 cards give a fair board. */
const DECKS = 4;

/** The sets of four rising cards that the places still allow. */
function setsOf(places: readonly (readonly number[])[]): number {
  const go = (i: number, above: number): number =>
    i === places.length
      ? 1
      : places[i].reduce((sum, n) => sum + (n > above ? go(i + 1, n) : 0), 0);
  return go(0, 0);
}

const effortFrom = (d: CardsData, sets: number): number =>
  100 * d.cards.length +
  200 * d.rules.filter((r) => r.kind !== "at").length +
  Math.round(300 * Math.log10(Math.max(1, sets)));

const effortOf = (data: unknown): number =>
  effortFrom(data as CardsData, setsOf(lookedAt(data as CardsData)));

/** Whether each rule is needed for the four cards to be the only ones. */
const allNeeded = (d: CardsData): boolean =>
  d.rules.every(
    (_, i) =>
      solutions({ ...d, rules: d.rules.filter((_, k) => k !== i) }, 2).length >
      1,
  );

const ofKind = (d: CardsData, kind: Rule["kind"]) =>
  d.rules.filter((r) => r.kind === kind).length;

/** One deck with its rules, or why it is no board of the aim. */
function tried(next: () => number, aim: Ranked) {
  const shape = SHAPES[aim];
  const draw = (least: number, most: number) =>
    least + Math.floor(next() * (most - least + 1));
  const one = <T>(list: readonly T[]): T => list[draw(0, list.length - 1)];
  const shuffled = shuffler(next);
  const cards = Array.from({ length: shape.cards }, () => ({
    c: one(COLORS),
    s: one(LOOKS),
  }));
  const pick = shuffled(cards.map((_, i) => i + 1))
    .slice(0, PICKED)
    .sort((a, b) => a - b);

  // One rule of a kind as it is true of the four.
  const countRules = shuffled([...COLORS, ...LOOKS, "even" as const]).map(
    (of): Rule => ({
      kind: "count",
      of,
      n: pick.filter((n) => has(cards, n, of)).length,
    }),
  );
  const atRules = shuffled(PLACES).map((i): Rule => {
    const card = cards[pick[i - 1] - 1];
    return { kind: "at", i, is: next() < 0.5 ? card.c : card.s };
  });
  const sum: Rule = {
    kind: "sum",
    n: pick.reduce((a, b) => a + b, 0),
  };
  const span: Rule = { kind: "span", n: pick[PICKED - 1] - pick[0] };

  let rules: Rule[];
  if (aim === "easy") {
    // One of the four rules gives a card's number.
    const i = draw(1, PICKED);
    rules = atRules.map((r) =>
      r.kind === "at" && r.i === i ? { kind: "at", i, is: pick[i - 1] } : r,
    );
  } else if (aim === "medium") {
    // The first two cards by place, so that the sum decides the last two.
    const first = atRules.filter((r) => r.kind === "at" && r.i <= 2);
    rules = [...first, countRules[0], sum];
  } else {
    const at = atRules.slice(0, draw(...shape.at));
    const extra = shuffled([sum, span]).slice(0, draw(1, 2));
    const counts = countRules.slice(0, shape.rules - at.length - extra.length);
    rules = [...at, ...extra, ...counts];
  }
  const data: CardsData = { cards, rules: shuffled(rules) };
  if (unique(data) !== "unique") return { no: "more than one answer" };
  if (aim !== "easy" && !allNeeded(data)) return { no: "a rule not needed" };
  const at = ofKind(data, "at");
  const counts = ofKind(data, "count");
  if (
    at < shape.at[0] ||
    at > shape.at[1] ||
    counts < shape.count[0] ||
    counts > shape.count[1]
  ) {
    return { no: "kinds of rules" };
  }
  if (aim === "easy" && !direct(data)) return { no: "not direct" };
  // Else it would rank below the medium boards that need trying.
  if (aim === "hard" && direct(data)) return { no: "direct" };
  const sets = setsOf(lookedAt(data));
  if (sets > MOST_SETS) return { no: "too many cases" };
  // A sum must leave something to work out.
  if (aim === "medium" && sets < 2) return { no: "one rule at a time" };
  return {
    data,
    effort: effortFrom(data, sets),
    facts: {
      cards: cards.length,
      rules: data.rules.length,
      "rules that name a place": at,
      "rules that count": counts,
      "rules of a sum": ofKind(data, "sum"),
      "sets left after each rule alone": sets,
    },
  };
}

export function maker(): Generator {
  return {
    make(next, aim) {
      let made = tried(next, aim);
      for (let i = 1; i < DECKS && "no" in made; i++) made = tried(next, aim);
      return made;
    },
    same(data) {
      const { cards, rules } = data as CardsData;
      // The colors and the shapes can be named in any way.
      const orders = <T>(list: readonly T[]): T[][] =>
        list.length < 2
          ? [[...list]]
          : list.flatMap((first, i) =>
              orders(list.filter((_, k) => k !== i)).map((rest) => [
                first,
                ...rest,
              ]),
            );
      const texts = orders(COLORS).flatMap((colors) =>
        orders(LOOKS).map((looks) => {
          const named = relabel([...COLORS, ...LOOKS], [...colors, ...looks]);
          const word = <T>(v: T): T | string =>
            typeof v === "string" && v !== "even" ? named(v) : v;
          return canonical({
            cards: cards.map((card) => named(card.c) + named(card.s)),
            rules: rules
              .map((r) =>
                canonical(
                  r.kind === "at"
                    ? { ...r, is: word(r.is) }
                    : r.kind === "count"
                      ? { ...r, of: word(r.of) }
                      : r,
                ),
              )
              .sort(),
          });
        }),
      );
      return texts.sort()[0];
    },
    effortOf,
  };
}
