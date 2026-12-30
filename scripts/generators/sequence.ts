// Makes rounds of Next Number: each row is built from one kind of rule and kept
// when the type's own solver reads that same rule from it. The rows that add,
// take away, multiply or divide are few: they are listed once and picked from.
import { canonical } from "../../src/core/canonical.ts";
import type { Difficulty } from "../../src/core/level.ts";
import {
  direct,
  type SequenceData,
  unique,
} from "../../src/core/types/sequence.ts";
import {
  MAX_NUMBER,
  MAX_SHOWN,
  MIN_SHOWN,
  type Row,
} from "../../src/core/types/sequence-sim.ts";
import { fits, GIVEN, type Kind } from "../../src/core/types/sequence-solve.ts";
import { shuffler } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";

type Range = readonly [least: number, most: number];

/** What a row of each kind adds to the effort. */
const COSTS: Readonly<Record<Kind, number>> = {
  add: 1,
  times: 2,
  grow: 4,
  turns: 4,
  sum: 5,
  timesAdd: 7,
  stepsTimes: 7,
  timesTurns: 8,
  mixed: 8,
  turns3: 9,
};
/** A row with a number above this adds one more; an easy one has none. */
const SMALL = 100;

const MIDDLE: readonly Kind[] = ["grow", "turns", "sum"];
const COSTLY: readonly Kind[] = [
  "timesAdd",
  "stepsTimes",
  "timesTurns",
  "mixed",
  "turns3",
];
/** At most one row of a board multiplies or divides: there are few of them. */
const PLAIN: readonly Kind[] = ["add", "add", "add", "times"];

/** What the boards of an aim are like. */
type Shape = {
  rows: Range;
  /** How many of the rows are of `kinds`, each of another one. */
  marked: Range;
  kinds: readonly Kind[];
  /** The other rows are of these, each entry at most once. */
  others: readonly Kind[];
};

const SHAPES: Readonly<Record<Difficulty, Shape>> = {
  easy: { rows: [3, 3], marked: [0, 0], kinds: [], others: PLAIN },
  medium: { rows: [3, 4], marked: [1, 2], kinds: MIDDLE, others: PLAIN },
  // No plain rows, so that a hard board looks like one: its effort is at least
  // 22, and that of a medium one at most 15.
  hard: { rows: [4, 5], marked: [2, 3], kinds: COSTLY, others: MIDDLE },
};

/** Tries for one row: they run out when hardly any of its kind is left. */
const ROW_TRIES = 200;

/** A whole number from least to most. */
type Draw = (least: number, most: number) => number;

/** The numbers of a row, the next one too. */
type Numbers = readonly number[];

const textOf = (numbers: Numbers): string => numbers.slice(0, -1).join();

/** Whether a player finds the rule meant, and no other number can be next. */
function isFair(kind: Kind, numbers: Numbers): boolean {
  if (numbers.some((x) => x < 0 || x > MAX_NUMBER)) return false;
  const list = fits(numbers.slice(0, -1));
  return (
    list[0]?.kind === kind && list.every(({ next }) => next === numbers.at(-1))
  );
}

/** Every fair row of a plain kind up to `most`, going up and going down. */
function listed(
  kind: Kind,
  first: number,
  most: number,
  at: (first: number, by: number, i: number) => number,
): Numbers[] {
  const rows: Numbers[] = [];
  for (let from = first; from <= most; from++)
    for (let by = 1; at(from, by, MIN_SHOWN) <= most; by++)
      for (let n = MIN_SHOWN; n <= MAX_SHOWN && at(from, by, n) <= most; n++) {
        const up = Array.from({ length: n + 1 }, (_, i) => at(from, by, i));
        rows.push(up, [...up].reverse());
      }
  return rows.filter((numbers) => isFair(kind, numbers));
}

const isSmall = (numbers: Numbers): boolean => Math.max(...numbers) <= SMALL;

const ADD = listed("add", 0, SMALL, (from, by, i) => from + by * i);
const TIMES = listed("times", 1, MAX_NUMBER, (from, by, i) => from * by ** i);
const EASY_TIMES = TIMES.filter(isSmall);
/** Every row that an easy board can have. */
const EASY: ReadonlySet<string> = new Set([...ADD, ...EASY_TIMES].map(textOf));

const signed = (draw: Draw, most: number): number =>
  draw(1, most) * (draw(0, 1) ? 1 : -1);

/** `n` numbers with these steps between them, the least one drawn. */
function stepped(draw: Draw, n: number, step: (i: number) => number): Numbers {
  const numbers = [0];
  for (let i = 0; i < n - 1; i++) numbers.push(numbers[i] + step(i));
  const up = draw(0, 40) - Math.min(...numbers);
  return numbers.map((x) => x + up);
}

/** The same with steps that all go one way, growing or shrinking. */
function bent(draw: Draw, n: number, step: (i: number) => number): Numbers {
  const way = draw(0, 1) ? 1 : -1;
  const numbers = stepped(draw, n, (i) => way * step(i));
  return draw(0, 1) ? numbers : [...numbers].reverse();
}

/** `n` numbers, each made from those before it. */
function chained(
  first: Numbers,
  n: number,
  after: (numbers: Numbers) => number,
): Numbers {
  const numbers = [...first];
  while (numbers.length < n) numbers.push(after(numbers));
  return numbers;
}

/** `n` numbers that may follow the rule of a kind; `isFair` has the last word. */
function drawn(draw: Draw, kind: Kind, n: number, most: number): Numbers {
  switch (kind) {
    case "add":
      return ADD[draw(0, ADD.length - 1)];
    case "times": {
      const list = most === SMALL ? EASY_TIMES : TIMES;
      return list[draw(0, list.length - 1)];
    }
    case "grow": {
      const [first, more] = [draw(1, 12), draw(1, 5)];
      return bent(draw, n, (i) => first + more * i);
    }
    case "stepsTimes": {
      const [first, factor] = [draw(1, 12), draw(2, 4)];
      return bent(draw, n, (i) => first * factor ** i);
    }
    case "turns":
    case "turns3": {
      const steps = Array.from({ length: kind === "turns" ? 2 : 3 }, () =>
        signed(draw, 15),
      );
      return stepped(draw, n, (i) => steps[i % steps.length]);
    }
    case "sum":
      return chained(
        [draw(1, 15), draw(1, 15)],
        n,
        (all) => all[all.length - 1] + all[all.length - 2],
      );
    case "timesAdd": {
      const [factor, more] = [draw(2, 4), signed(draw, 9)];
      return chained(
        [draw(1, 12)],
        n,
        (all) => (all.at(-1) ?? 0) * factor + more,
      );
    }
    case "timesTurns": {
      const [factor, more, start] = [draw(2, 4), signed(draw, 9), draw(0, 1)];
      return chained([draw(1, 12)], n, (all) => {
        const last = all.at(-1) ?? 0;
        return (all.length - 1) % 2 === start ? last * factor : last + more;
      });
    }
    case "mixed": {
      const first = [draw(0, 40), draw(0, 40)];
      const steps = [signed(draw, 12), signed(draw, 12)];
      return Array.from(
        { length: n },
        (_, i) => first[i % 2] + steps[i % 2] * Math.floor(i / 2),
      );
    }
  }
}

const isUp = ({ shown }: Row): boolean => shown[1] > shown[0];

/** A generator for one batch: it gives no row twice and none it is told of. */
export function makeSequence(): Generator {
  /** The rows of all boards so far, given out or told of. */
  const used = new Set<string>();
  /** The easy ones among those told of. */
  const easyKnown = new Set<string>();

  const rowOf = (draw: Draw, kind: Kind, most: number): Row | null => {
    // With fewer numbers `unique` does not take the rule for confirmed.
    const least = Math.max(MIN_SHOWN, GIVEN[kind] + 2);
    for (let n = 0; n < ROW_TRIES; n++) {
      const numbers = drawn(draw, kind, draw(least, MAX_SHOWN) + 1, most);
      if (used.has(textOf(numbers)) || !isFair(kind, numbers)) continue;
      // Nothing to find out where two numbers only take turns.
      if (numbers[0] === numbers[2]) continue;
      return { shown: numbers.slice(0, -1), next: numbers.at(-1) ?? 0 };
    }
    return null;
  };

  return {
    make(next, aim) {
      const shape = SHAPES[aim];
      const shuffled = shuffler(next);
      const draw: Draw = (least, most) =>
        least + Math.floor(next() * (most - least + 1));
      const count = draw(...shape.rows);
      const marked = draw(...shape.marked);
      const kinds = shuffled([
        ...shuffled(shape.kinds).slice(0, marked),
        ...shuffled(shape.others).slice(0, count - marked),
      ]);
      const most = aim === "easy" ? SMALL : MAX_NUMBER;
      const rows = kinds.flatMap((kind) => rowOf(draw, kind, most) ?? []);
      if (rows.length < count) return { no: "no row left" };
      if (aim === "easy" && new Set(rows.map(isUp)).size < 2) {
        return { no: "all one way" };
      }
      const data: SequenceData = { rows };
      if (unique(data) !== "unique") return { no: "unfair" };
      if (aim === "easy" && !direct(data)) return { no: "not direct" };
      for (const { shown } of rows) used.add(shown.join());
      const greatest = rows.map((row) => Math.max(...row.shown, row.next));
      const among = (list: readonly Kind[]) =>
        kinds.filter((kind) => list.includes(kind)).length;
      return {
        data,
        effort:
          kinds.reduce((sum, kind) => sum + COSTS[kind], 0) +
          greatest.filter((x) => x > SMALL).length,
        facts: {
          rows: count,
          "rows of grow, turns or sum": among(MIDDLE),
          "rows of the five costliest kinds": among(COSTLY),
          "greatest number": Math.max(...greatest),
        },
      };
    },
    same(data) {
      const texts = (data as SequenceData).rows.map(({ shown }) =>
        shown.join(),
      );
      return canonical(texts.sort());
    },
    known(data) {
      for (const { shown } of (data as SequenceData).rows) {
        const text = shown.join();
        used.add(text);
        if (EASY.has(text)) easyKnown.add(text);
      }
    },
    pool: () => ({
      "easy rows": EASY.size,
      "easy rows, add": ADD.length,
      "easy rows, times": EASY_TIMES.length,
      "easy rows of hand-made and known levels": easyKnown.size,
    }),
  };
}
