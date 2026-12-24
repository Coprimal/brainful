import { levelProblem, type SequenceData } from "./sequence-sim.ts";

// The closed list of rules a row of numbers may follow. A row is good when
// every rule that fits all its numbers leads to one and the same next number,
// and one of them is well confirmed by the numbers shown.

/** From the plainest to the hardest to see, with how many numbers a rule has
 * to be given before it says what comes next. */
export const GIVEN = {
  /** Always the same added or taken away. */
  add: 2,
  /** Always multiplied or divided by the same. */
  times: 2,
  /** Steps that grow or shrink by the same. */
  grow: 3,
  /** Two steps in turn. */
  turns: 3,
  /** The sum of the two before. */
  sum: 2,
  /** Multiplied, then something added or taken away, every time. */
  timesAdd: 3,
  /** Steps that are multiplied or divided by the same. */
  stepsTimes: 3,
  /** Multiplied and added in turn. */
  timesTurns: 3,
  /** Two rows mixed, each adding its own step. */
  mixed: 4,
  /** Three steps in turn. */
  turns3: 4,
} as const;
export type Kind = keyof typeof GIVEN;
export const KINDS = Object.keys(GIVEN) as Kind[];

/**
 * `n`, by kind:
 * - `add`: the step. `times`: the factor. `sum`: nothing.
 * - `grow`: by how much a step changes, the first step and the last one shown.
 * - `stepsTimes`: the factor of the steps.
 * - `turns`, `turns3`: the steps. `mixed`: the step of each row.
 * - `timesAdd`: the factor, what is added. `timesTurns`: the same, then 0 when
 *   the row starts with the factor, 1 when it starts with the sum.
 *
 * A factor below 0 divides: -2 means "divided by 2".
 */
export type Rule = { kind: Kind; n: number[] };
/** A rule with the number it leads to. */
export type Fit = Rule & { next: number };

const MAX_FACTOR = 12;
const UP = Array.from({ length: MAX_FACTOR - 1 }, (_, i) => i + 2);
const FACTORS = [...UP, ...UP.map((f) => -f)];
/** With more to add, a player sees the steps and not this. */
const MAX_ADDED = 9;

const mul = (x: number, f: number): number => (f > 0 ? x * f : x / -f);

/** The steps from each number to the one after it. */
export const stepsOf = (shown: readonly number[]): number[] =>
  shown.slice(1).map((x, i) => x - (shown[i] as number));

/** The kinds whose rule can be read off the steps alone. */
export const IN_STEPS: readonly Kind[] = [
  "add",
  "grow",
  "turns",
  "stepsTimes",
  "turns3",
];

/** Every rule of a kind that could fit: its numbers and how it gets number
 * `i` from those before it. */
type Try = { n: number[]; at: (i: number) => number; from?: number };

function tries(kind: Kind, shown: readonly number[]): Try[] {
  const s = (i: number) => shown[i] as number;
  const steps = stepsOf(shown);
  const [a = 0, b = 0, c = 0] = steps;
  switch (kind) {
    case "add":
      return a === 0 ? [] : [{ n: [a], at: (i) => s(i - 1) + a }];
    case "times":
      return FACTORS.map((f) => ({ n: [f], at: (i) => mul(s(i - 1), f) }));
    case "grow":
      return a === b
        ? []
        : [
            {
              n: [b - a, a, steps.at(-1) ?? 0],
              at: (i) => s(i - 1) + a + (b - a) * (i - 1),
            },
          ];
    case "turns":
      return a === b
        ? []
        : [{ n: [a, b], at: (i) => s(i - 1) + (i % 2 ? a : b) }];
    case "turns3":
      return a === b && b === c
        ? []
        : [
            {
              n: [a, b, c],
              at: (i) => s(i - 1) + ([a, b, c][(i - 1) % 3] as number),
            },
          ];
    case "sum":
      return [{ n: [], at: (i) => s(i - 1) + s(i - 2), from: 2 }];
    case "timesAdd":
      return UP.flatMap((f) => {
        const more = s(1) - s(0) * f;
        return more === 0 || Math.abs(more) > MAX_ADDED
          ? []
          : [{ n: [f, more], at: (i: number) => s(i - 1) * f + more }];
      });
    case "stepsTimes":
      return a === 0
        ? []
        : FACTORS.map((f) => ({
            n: [f],
            at: (i) => s(i - 1) + mul(s(i - 1) - s(i - 2), f),
            from: 2,
          }));
    case "timesTurns":
      return UP.flatMap((f) =>
        [0, 1].flatMap((start) => {
          const more = start === 0 ? b : a;
          const at = (i: number) =>
            (i - 1) % 2 === start ? s(i - 1) * f : s(i - 1) + more;
          return more === 0 ? [] : [{ n: [f, more, start], at }];
        }),
      );
    case "mixed": {
      const [even, odd] = [a + b, b + c];
      return even === 0 && odd === 0
        ? []
        : [
            {
              n: [even, odd],
              at: (i) => s(i - 2) + (i % 2 ? odd : even),
              from: 2,
            },
          ];
    }
  }
}

/** Every rule that fits all the numbers and is confirmed by at least one of
 * them, the plainest first. */
export function fits(shown: readonly number[]): Fit[] {
  return KINDS.filter((kind) => shown.length > GIVEN[kind]).flatMap((kind) =>
    tries(kind, shown)
      .filter(({ at, from = 1 }) =>
        shown.every((x, i) => i < from || at(i) === x),
      )
      .map(({ n, at }) => ({ kind, n, next: at(shown.length) })),
  );
}

/** The rule to tell a player: the plainest one. */
export const ruleOf = (shown: readonly number[]): Rule | undefined =>
  fits(shown)[0];

/** Whether every row has one next number that can be defended, and it is the
 * one in the level. */
export function unique(data: unknown): "unique" | "none" | "multiple" {
  if (levelProblem(data)) return "none";
  const found = (data as SequenceData).rows.map(({ shown, next }) => {
    const list = fits(shown);
    if (new Set(list.map((f) => f.next)).size > 1) return "multiple";
    const sure = list.some((f) => shown.length >= GIVEN[f.kind] + 2);
    return sure && list[0]?.next === next ? "unique" : "none";
  });
  return found.find((f) => f !== "unique") ?? "unique";
}

const EASY_ROWS = 3;
const EASY_MAX = 100;

/** An easy round is short, stays at small numbers, and every row does the
 * same all the way: adds, takes away, multiplies or divides. */
export function direct(data: unknown): boolean {
  if (levelProblem(data)) return false;
  const { rows } = data as SequenceData;
  return (
    rows.length === EASY_ROWS &&
    rows.every(({ shown, next }) => {
      const kind = ruleOf(shown)?.kind;
      return (
        (kind === "add" || kind === "times") &&
        Math.max(...shown, next) <= EASY_MAX
      );
    })
  );
}
