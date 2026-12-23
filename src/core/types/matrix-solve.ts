import {
  CELLS,
  type Figure,
  keyOf,
  levelProblem,
  type MatrixData,
  type Question,
  RANGES,
  SCALES,
  type Scale,
} from "./matrix-sim.ts";

// The closed list of rules a matrix question may follow. Each property is
// looked at by itself, along the rows and along the columns: a rule fits when
// both full lines follow it and the third can still be completed with it. A
// question is good when all that fits leads to one and the same picture.

export type Prop = "shape" | "dots" | Scale;
/** From the plainest to the hardest to see. */
export const KINDS = [
  /** Three alike. */
  "same",
  /** `by` more (or less) each time, equal in every line. */
  "step",
  /** The same three in every line, in any order. */
  "each",
  /** The third is the sum or the difference of the others. */
  "plus",
  "minus",
  /** Dots in one of the others or both, in both, in just one of them. */
  "or",
  "and",
  "xor",
  /** Dots of the first that the second does not have, or the other way. */
  "first",
  "second",
] as const;
export type Kind = (typeof KINDS)[number];
export type Axis = "rows" | "cols";
export type Rule = { prop: Prop; axis: Axis; kind: Kind; by?: number };
/** A rule with what it puts in the gap. */
export type Fit = Rule & { value: string | number };

type Value = string | number;
type Line = readonly Value[];

/** The three lines along an axis; the last one has two values. */
const linesOf = (v: readonly Value[], axis: Axis): Line[] =>
  [0, 1, 2].map((line) =>
    [0, 1, 2]
      .map((i) => (axis === "rows" ? line * 3 + i : i * 3 + line))
      .filter((i) => i < CELLS)
      .map((i) => v[i] as Value),
  );

/** Dots joined place by place. */
const join = (a: string, b: string, on: (a: boolean, b: boolean) => boolean) =>
  [...a].map((c, i) => (on(c === "*", b[i] === "*") ? "*" : ".")).join("");

const THIRD: Partial<Record<Kind, (a: never, b: never) => Value>> = {
  plus: (a: number, b: number) => a + b,
  minus: (a: number, b: number) => Math.abs(a - b),
  or: (a: string, b: string) => join(a, b, (x, y) => x || y),
  and: (a: string, b: string) => join(a, b, (x, y) => x && y),
  xor: (a: string, b: string) => join(a, b, (x, y) => x !== y),
  first: (a: string, b: string) => join(a, b, (x, y) => x && !y),
  second: (a: string, b: string) => join(a, b, (x, y) => y && !x),
};

const NUMBERS: readonly Kind[] = ["same", "step", "each"];
const KINDS_OF: Record<Prop, readonly Kind[]> = {
  shape: ["same", "each"], // shapes have no order
  fill: NUMBERS,
  size: NUMBERS,
  turn: NUMBERS,
  count: [...NUMBERS, "plus", "minus"],
  dots: ["same", "each", "or", "and", "xor", "first", "second"],
};

const inRange = (prop: Prop, v: number): boolean => {
  if (prop === "shape" || prop === "dots") return false;
  const [min, max] = RANGES[prop];
  return v >= min && v <= max;
};

/** What `kind` puts at the end of the third line, or null when it does not
 * fit the lines. */
function complete(
  prop: Prop,
  kind: Kind,
  lines: Line[],
): Omit<Fit, "prop" | "axis" | "kind"> | null {
  const [one = [], two = [], [a, b] = []] = lines;
  if (a === undefined || b === undefined) return null;
  const full = [one, two];
  if (kind === "same")
    return a === b && full.every((l) => new Set(l).size === 1)
      ? { value: a }
      : null;
  if (kind === "each") {
    const set = [...one].sort().join();
    const left = [...one];
    for (const v of [a, b]) {
      const at = left.indexOf(v);
      if (at < 0) return null;
      left.splice(at, 1);
    }
    return [...two].sort().join() === set ? { value: left[0] as Value } : null;
  }
  if (kind === "step") {
    const wrap = prop === "turn" ? 8 : 0;
    const by = (x?: Value, y?: Value) => {
      const d = Number(y) - Number(x);
      return wrap ? (d + wrap) % wrap : d;
    };
    const step = by(a, b);
    if (step === 0) return null;
    const isStep = (l: Line) =>
      by(l[0], l[1]) === step && by(l[1], l[2]) === step;
    const next = Number(b) + step;
    const value = wrap ? next % wrap : next;
    return full.every(isStep) && inRange(prop, value)
      ? { value, by: step }
      : null;
  }
  const third = THIRD[kind] as (a: Value, b: Value) => Value;
  if (!full.every(([x = 0, y = 0, z]) => third(x, y) === z)) return null;
  const value = third(a, b);
  return prop === "dots" || inRange(prop, Number(value)) ? { value } : null;
}

/** The properties of a question with their eight values. */
function valuesOf(q: Question): Map<Prop, readonly Value[]> {
  if (q.kind === "dots") return new Map([["dots", q.cells]]);
  const props = (["shape", ...SCALES] as const).filter(
    (p) => q.cells[0]?.[p] !== undefined,
  );
  return new Map(
    props.map((p) => [p, q.cells.map((c) => c[p] as Value)] as const),
  );
}

/** Every rule that fits, by property, the plainest first. */
export function fits(q: Question): Map<Prop, Fit[]> {
  const out = new Map<Prop, Fit[]>();
  for (const [prop, values] of valuesOf(q)) {
    const found = KINDS_OF[prop].flatMap((kind) =>
      (["rows", "cols"] as const).flatMap((axis) => {
        const got = complete(prop, kind, linesOf(values, axis));
        return got ? [{ prop, axis, kind, ...got }] : [];
      }),
    );
    out.set(prop, found);
  }
  return out;
}

/** The rules to tell a player: the plainest one of each property that is not
 * the same in all pictures. */
export function rulesOf(q: Question): Rule[] {
  const values = valuesOf(q);
  return [...fits(q)].flatMap(([prop, [rule]]) =>
    rule && new Set(values.get(prop)).size > 1 ? [rule] : [],
  );
}

/** The pictures the rules lead to: how many, and the one when it is one. */
function told(q: Question): "none" | "multiple" | string {
  const picture: Record<string, Value> = {};
  for (const [prop, list] of fits(q)) {
    if (list.length === 0) return "none";
    const values = new Set(list.map((f) => f.value));
    if (values.size > 1) return "multiple";
    picture[prop] = list[0]?.value as Value;
  }
  return keyOf((picture.dots as string) ?? (picture as unknown as Figure));
}

/** Whether every question has one answer that can be defended, and it is the
 * one at `answer`. */
export function unique(data: unknown): "unique" | "none" | "multiple" {
  if (levelProblem(data)) return "none";
  const found = (data as MatrixData).questions.map((q) => {
    const key = told(q);
    if (key === "none" || key === "multiple") return key;
    const right = q.options[q.answer];
    return right !== undefined && keyOf(right) === key ? "unique" : "none";
  });
  return found.find((f) => f !== "unique") ?? "unique";
}

/** An easy round is short, and a line is always alike or goes up or down by
 * the same step; at most two things change. */
export function direct(data: unknown): boolean {
  if (levelProblem(data)) return false;
  const { questions } = data as MatrixData;
  return (
    questions.length === 3 &&
    questions.every((q) => {
      const rules = rulesOf(q);
      return (
        rules.length <= 2 &&
        rules.every((r) => r.kind === "same" || r.kind === "step")
      );
    })
  );
}
