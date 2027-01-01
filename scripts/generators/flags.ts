// Makes rounds of Flags: countries by how well their flag is known, some of
// them beside flags that look like it. The countries asked least so far are
// asked first, and two rounds of a band share at most half of their countries.
// One look-alike of the country asked comes with two other flags that look
// alike, as well known as these two and as often seen beside them as they are
// themselves, so that a pair of alike flags does not point to the right one.
import { canonical } from "../../src/core/canonical.ts";
import type { Ranked } from "../../src/core/level.ts";
import {
  COUNTRIES,
  LOOK_ALIKES,
  type Tier,
  TWINS,
} from "../../src/core/types/flags-countries.ts";
import {
  direct,
  type FlagsData,
  hasLookAlikes,
  OTHERS,
  type Question,
} from "../../src/core/types/flags-sim.ts";
import { shuffler } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";

type Range = readonly [least: number, most: number];

/** What the rounds of an aim are like. */
type Shape = {
  questions: number;
  /** The tiers asked: the better known one and the rarer one. */
  tiers: readonly [Tier, Tier];
  /** How many of the countries asked are of the rarer tier. */
  rare: Range;
  /** How many questions have a flag that looks like the one asked. */
  beside: Range;
  timeLimit?: number;
};

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  easy: { questions: 8, tiers: [1, 1], rare: [0, 0], beside: [0, 0] },
  medium: {
    questions: 10,
    tiers: [1, 2],
    rare: [3, 6],
    beside: [2, 3],
    timeLimit: 90,
  },
  hard: {
    questions: 15,
    tiers: [2, 3],
    rare: [2, 6],
    beside: [9, 12],
    timeLimit: 120,
  },
};

const CODES = [...COUNTRIES.keys()];
const tierOf = (code: string): Tier => COUNTRIES.get(code) ?? 1;

const areTwins = (a: string, b: string): boolean =>
  TWINS.some((pair) => pair.includes(a) && pair.includes(b));
const alike = (a: string, b: string): boolean => hasLookAlikes([a, b]);

/** The flags that may stand beside a country as its look-alikes. */
const partnersOf = (code: string): string[] => [
  ...new Set(
    LOOK_ALIKES.filter((group) => group.includes(code))
      .flat()
      .filter((other) => other !== code && !areTwins(code, other)),
  ),
];

/** Every two flags that look alike, but for those that look the same. */
const PAIRS: readonly (readonly [string, string])[] = LOOK_ALIKES.flatMap(
  (group) =>
    group.flatMap((a, i) =>
      group
        .slice(i + 1)
        .filter((b) => !areTwins(a, b))
        .map((b) => [a, b] as const),
    ),
);

const tiersOf = (pair: readonly string[]): string =>
  pair.map(tierOf).sort().join();
const pairOf = (pair: readonly string[]): string => [...pair].sort().join();

const isBeside = ({ ask, others }: Question): boolean =>
  others.some((other) => alike(ask, other));

const keyOf = ({ ask, others }: Question): string =>
  `${ask} ${[...others].sort().join()}`;

/** The two wrong flags that are alike each other, where the one asked has one
 * look-alike beside it and they are the rest. */
const decoysOf = ({ ask, others }: Question): string[] => {
  const rest = others.filter((o) => !alike(ask, o));
  return rest.length === 2 && hasLookAlikes(rest) ? rest : [];
};

function effortOf(data: unknown): number {
  const { questions } = data as FlagsData;
  const n = questions.length;
  const tiers = questions.reduce((sum, q) => sum + tierOf(q.ask), 0);
  return Math.round(
    1000 * (tiers / n - 1) + 200 * questions.filter(isBeside).length + 50 * n,
  );
}

/** A generator for one batch. */
export function maker(): Generator {
  /** How often each country was asked. */
  const asked = new Map<string, number>();
  /** The countries of each earlier round. */
  const rounds: ReadonlySet<string>[] = [];
  const questionsMade = new Set<string>();
  /** For each pair: how often it was only beside, less how often asked about. */
  const spare = new Map<string, number>();
  const count = (pair: readonly string[], by: number) =>
    spare.set(pairOf(pair), (spare.get(pairOf(pair)) ?? 0) + by);
  /** The boards given out per aim: they show names and flags in turn. */
  const given: Record<Ranked, number> = { easy: 0, medium: 0, hard: 0 };

  const remember = ({ questions }: FlagsData) => {
    for (const q of questions) {
      questionsMade.add(keyOf(q));
      asked.set(q.ask, (asked.get(q.ask) ?? 0) + 1);
      const decoys = decoysOf(q);
      if (decoys.length > 0) {
        count([q.ask, ...q.others.filter((o) => !decoys.includes(o))], -1);
        count(decoys, 1);
      }
    }
    rounds.push(new Set(questions.map((q) => q.ask)));
  };

  return {
    make(next, aim) {
      const shape = SHAPES[aim];
      const shuffled = shuffler(next);
      const draw = ([least, most]: Range) =>
        least + Math.floor(next() * (most - least + 1));
      const n = shape.questions;
      const rare = draw(shape.rare);
      const beside = draw(shape.beside);
      const tiers = shuffled(
        Array.from({ length: n }, (_, i) => shape.tiers[i < rare ? 1 : 0]),
      );

      const asks: string[] = [];
      for (const [i, tier] of tiers.entries()) {
        // The first `beside` questions need a country with a look-alike.
        const [best] = CODES.filter(
          (code) =>
            tierOf(code) === tier &&
            !asks.includes(code) &&
            (i >= beside || partnersOf(code).length > 0),
        )
          .map((code) => ({ code, rank: (asked.get(code) ?? 0) + 2 * next() }))
          .sort((a, b) => a.rank - b.rank);
        asks.push(best.code);
      }

      /** The decoys of this round: a pair that came twice would be known. */
      const paired = new Set<string>();
      const questionOf = (ask: string, isLookedAt: boolean): Question => {
        const tier = tierOf(ask);
        const others: string[] = [];
        if (isLookedAt) {
          const partners = shuffled(partnersOf(ask));
          const many =
            partners.length >= OTHERS && draw([0, 1]) === 1 ? OTHERS : 1;
          for (const code of partners)
            if (others.length < many && !others.some((o) => areTwins(o, code)))
              others.push(code);
          // Else the country asked could be the only rare one of the four.
          if (others.every((code) => tierOf(code) < tier)) others.length = 1;
          if (others.length === 1) {
            // Two more that are alike each other and like neither of these,
            // of the same two tiers, so that the tiers tell nothing. Where
            // those are too few, the rarer of them is as rare as the one asked.
            const taken = [ask, ...others];
            const free = PAIRS.filter(
              (pair) =>
                pair.every(
                  (code) =>
                    !paired.has(code) &&
                    taken.every((o) => o !== code && !alike(o, code)),
                ) &&
                !questionsMade.has(
                  keyOf({ ask, others: [...others, ...pair] }),
                ),
            );
            let from = free.filter((pair) => tiersOf(pair) === tiersOf(taken));
            if (from.length < 3)
              from = free.filter((pair) => {
                const [low, high] = pair.map(tierOf).sort();
                return high === tier && low >= tier - 1;
              });
            const [least] = from
              .map((pair) => ({
                pair,
                rank: (spare.get(pairOf(pair)) ?? 0) + 2 * next(),
              }))
              .sort((a, b) => a.rank - b.rank);
            if (least) others.push(...least.pair);
          }
        }
        // The rest are as well known as the one asked, and look like nothing
        // in the question.
        for (const code of shuffled(CODES)) {
          if (others.length === OTHERS) break;
          if (
            tierOf(code) === tier &&
            [ask, ...others].every((o) => o !== code && !alike(o, code))
          )
            others.push(code);
        }
        return { ask, others: shuffled(others) };
      };
      // A country beside all three of its look-alikes allows one question
      // only: it is drawn again, with fewer of them.
      const questions = asks.map((ask, i) => {
        let question = questionOf(ask, i < beside);
        for (let t = 1; t < 9 && questionsMade.has(keyOf(question)); t++)
          question = questionOf(ask, i < beside);
        for (const code of decoysOf(question)) paired.add(code);
        return question;
      });

      const half = Math.floor(n / 2);
      const isClose = rounds.some(
        (round) =>
          round.size === n && asks.filter((a) => round.has(a)).length > half,
      );
      if (isClose) return { no: "shares too many countries" };
      if (questions.some((q) => questionsMade.has(keyOf(q)))) {
        return { no: "repeats a question" };
      }

      const data: FlagsData = {
        show: given[aim] % 2 === 0 ? "name" : "flag",
        questions: shuffled(questions),
      };
      if (aim === "easy" && !direct(data)) return { no: "not direct" };
      given[aim]++;
      remember(data);
      return {
        data,
        effort: effortOf(data),
        timeLimit: shape.timeLimit,
        prompt:
          data.show === "name"
            ? "Pick the flag of each country."
            : "Pick the country each flag belongs to.",
        facts: {
          questions: n,
          "questions beside a look-alike": questions.filter(isBeside).length,
          "countries of the rarer tier": rare,
          "highest tier asked": Math.max(...asks.map(tierOf)),
        },
      };
    },
    same(data) {
      return canonical((data as FlagsData).questions.map(keyOf).sort());
    },
    effortOf,
    known(data) {
      remember(data as FlagsData);
    },
    pool: () => ({
      "countries of tier 1": CODES.filter((c) => tierOf(c) === 1).length,
      "countries of tier 2": CODES.filter((c) => tierOf(c) === 2).length,
      "countries of tier 3": CODES.filter((c) => tierOf(c) === 3).length,
    }),
  };
}
