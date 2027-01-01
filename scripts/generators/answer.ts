// Makes boards of Mystery Number: every shape gets a number first, and the
// lines are written so that each one is true of them.
import { canonical } from "../../src/core/canonical.ts";
import type { Ranked } from "../../src/core/level.ts";
import {
  type AnswerData,
  direct,
  unique,
} from "../../src/core/types/answer.ts";
import {
  LETTERS,
  levelProblem,
  MAX_NUMBER,
  type Puzzle,
  parse,
  tokensOf,
} from "../../src/core/types/answer-sim.ts";
import { lettersInOrder } from "../../src/core/types/answer-solve.ts";
import { shuffler } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";

type Range = readonly [least: number, most: number];

/** What the boards of an aim are like. */
type Shape = {
  /** The numbers behind the shapes. */
  values: Range;
  /** The greatest result of a line, the asked one too. */
  most: number;
};

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  easy: { values: [1, 10], most: 20 },
  medium: { values: [2, 12], most: 99 },
  hard: { values: [2, 15], most: 150 },
};

/** A line that is true of the shapes, and the number it comes to. */
type Line = { text: string; value: number };

/**
 * How often a player has to use two lines at once: no line has just one shape
 * left that it settles.
 */
function together(data: AnswerData): number {
  const { clues } = parse(data.lines) as Puzzle;
  const found = lettersInOrder(data);
  const values = Array<number>(LETTERS.length).fill(Number.NaN);
  const open = (k: number) => Number.isNaN(values[k]);
  let times = 0;
  for (;;) {
    const rest = found.filter(([letter]) => open(LETTERS.indexOf(letter)));
    if (rest.length === 0) return times;
    const settled = clues.some((clue) => {
      const [k, ...others] = clue.letters.filter(open);
      if (k === undefined || others.length > 0) return false;
      const fits: number[] = [];
      for (let n = 0; n <= MAX_NUMBER; n++) {
        values[k] = n;
        if (clue.left(values) === clue.right(values)) fits.push(n);
      }
      values[k] = fits.length === 1 ? fits[0] : Number.NaN;
      return fits.length === 1;
    });
    if (settled) continue;
    const [letter, n] = rest[0];
    values[LETTERS.indexOf(letter)] = n;
    times++;
  }
}

/**
 * Whether the player needs the line `out`: without it the asked number can
 * still be another one. `unique` does not tell: it wants every shape settled.
 */
function needed(data: AnswerData, out: number): boolean {
  const puzzle = parse(data.lines.filter((_, i) => i !== out));
  // An asked shape is in no other line.
  if (typeof puzzle === "string") return true;
  const values = Array<number>(LETTERS.length).fill(Number.NaN);
  const open = (k: number) => Number.isNaN(values[k]);
  const other = (): boolean => {
    // The line with the fewest shapes still open goes on.
    const [next] = puzzle.clues
      .map((clue) => clue.letters.filter(open))
      .filter((left) => left.length > 0)
      .sort((a, b) => a.length - b.length);
    if (!next) return puzzle.asked(values) !== Number(data.answer);
    const k = next[0];
    for (let n = 0; n <= MAX_NUMBER; n++) {
      values[k] = n;
      const fits = puzzle.clues.every(
        (clue) =>
          clue.letters.some(open) || clue.left(values) === clue.right(values),
      );
      if (fits && other()) return true;
    }
    values[k] = Number.NaN;
    return false;
  };
  return other();
}

const shapesOf = (data: AnswerData): string[] => [
  ...new Set(data.lines.flatMap(tokensOf).filter((t) => LETTERS.includes(t))),
];
const timesOf = (data: AnswerData): number =>
  data.lines.join("").split("×").length - 1;

const effortFrom = (data: AnswerData, two: number): number =>
  300 * shapesOf(data).length + 200 * timesOf(data) + 300 * two;

const effortOf = (data: unknown): number =>
  effortFrom(data as AnswerData, together(data as AnswerData));

/** A side that is only a sum or only a product reads the same in any order. */
const settled = (side: string): string => {
  const sign = ["+", "×"].find((s) =>
    new RegExp(`^[A-F0-9]+( \\${s} [A-F0-9]+)+$`).test(side),
  );
  return sign ? side.split(` ${sign} `).sort().join(` ${sign} `) : side;
};

const orders = <T>(list: readonly T[]): T[][] =>
  list.length < 2
    ? [[...list]]
    : list.flatMap((first, i) =>
        orders(list.filter((_, k) => k !== i)).map((rest) => [first, ...rest]),
      );

export function maker(): Generator {
  return {
    make(next, aim) {
      const { values: range, most } = SHAPES[aim];
      const draw = (least: number, top: number) =>
        least + Math.floor(next() * (top - least + 1));
      const one = <T>(list: readonly T[]): T => list[draw(0, list.length - 1)];
      const shuffled = shuffler(next);
      const count = aim === "easy" ? 2 : aim === "medium" ? 3 : draw(4, 5);
      const v = Array.from({ length: count }, () => draw(...range));
      if (new Set(v).size < count) return { no: "two shapes alike" };

      /** The letter of each shape. */
      const x = shuffled([...LETTERS].slice(0, count));
      /** "A + B + B = 9" for the shapes added up. */
      const sum = (...shapes: number[]): Line => {
        const value = shapes.reduce((total, k) => total + v[k], 0);
        return {
          text: `${shapes.map((k) => x[k]).join(" + ")} = ${value}`,
          value,
        };
      };
      const take = (a: number, b: number): Line => ({
        text: `${x[a]} - ${x[b]} = ${v[a] - v[b]}`,
        value: v[a] - v[b],
      });
      const product = (a: number, b: number): Line => ({
        text: `${x[a]} × ${x[b]} = ${v[a] * v[b]}`,
        value: v[a] * v[b],
      });
      /** A line with the one shape `a`. */
      const alone = (a: number, times: boolean): Line => {
        if (times) return product(a, a);
        const k = draw(1, 9);
        return one([
          sum(a, a),
          sum(a, a, a),
          { text: `${x[a]} + ${k} = ${v[a] + k}`, value: v[a] + k },
        ]);
      };
      /** A line that brings the new shape `b` to the known shape `a`. */
      const brings = (a: number, b: number, times: boolean): Line => {
        if (times) return product(...one([[a, b] as const, [b, a] as const]));
        const sums = [sum(a, b), sum(b, a), sum(b, b, a), sum(a, b, b)];
        // An easy board only adds.
        return one(aim === "easy" ? sums : [...sums, take(b, a)]);
      };

      const lines: Line[] = [];
      let asked: string;
      if (aim === "easy") {
        lines.push(alone(0, false), brings(0, 1, false));
        const [a, b] = x;
        asked = one([
          `${b} + ${b}`,
          `${a} + ${b}`,
          `${a} + ${b} + ${b}`,
          `${b} + ${b} + ${b}`,
          `${b} + ${a} + ${a}`,
        ]);
      } else if (aim === "medium") {
        // One of the three lines multiplies.
        const times = draw(0, 2);
        lines.push(
          alone(0, times === 0),
          brings(0, 1, times === 1),
          brings(one([0, 1]), 2, times === 2),
        );
        const [a, b, c] = x;
        asked = one([
          `${b} × ${c}`,
          `${a} × ${c}`,
          `${c} × ${c}`,
          `${b} + ${c} × ${a}`,
          `${a} + ${b} + ${c}`,
        ]);
        // The line to start with is not the first one.
        const rest = shuffled([0, 1, 2]);
        const order = rest[0] === 0 ? [rest[1], rest[0], rest[2]] : rest;
        lines.splice(0, 3, ...order.map((i) => lines[i]));
      } else {
        // Some shapes can only be found from lines together.
        const core = one([
          [sum(0, 1), take(0, 1)],
          [sum(0, 0, 1), sum(0, 1, 1)],
          [sum(0, 1), sum(1, 2), sum(0, 2)],
        ]);
        lines.push(...core);
        for (let k = core.length === 3 ? 3 : 2; k < count; k++) {
          const a = draw(0, k - 1);
          const kind = draw(0, 2);
          if (kind < 2) {
            lines.push(brings(a, k, kind === 1));
            continue;
          }
          // One known shape times the new one makes three of another.
          const c = draw(0, k - 1);
          if (v[a] * v[k] !== 3 * v[c]) {
            lines.push(product(a, k));
            continue;
          }
          lines.push({
            text: `${x[a]} × ${x[k]} = ${x[c]} + ${x[c]} + ${x[c]}`,
            value: 3 * v[c],
          });
        }
        lines.splice(0, lines.length, ...shuffled(lines));
        const [a, b, c] = shuffled(x);
        asked = one([
          `(${a} + ${b}) × ${c}`,
          `${a} × ${b} + ${c}`,
          `${a} × ${b}`,
          `${a} + ${b} × ${c}`,
        ]);
      }
      if (lines.some(({ value }) => value < 0 || value > most)) {
        return { no: "a number too large or below 0" };
      }

      const given = lines.map(({ text }) => settled(text.split(" = ")[0]));
      if (given.includes(settled(asked))) return { no: "asks for a line" };

      const texts = [...lines.map(({ text }) => text), `${asked} = ?`];
      const puzzle = parse(texts);
      if (typeof puzzle === "string") return { no: "a line too long" };
      const all = Array<number>(LETTERS.length).fill(Number.NaN);
      for (const [k, name] of x.entries()) {
        all[LETTERS.indexOf(name)] = v[k];
      }
      const answer = puzzle.asked(all);
      if (answer < 10 || answer > most) return { no: "answer out of range" };

      const data: AnswerData = { lines: texts, answer: String(answer) };
      if (levelProblem(data)) return { no: "not a level" };
      if (shapesOf(data).length < count) return { no: "a shape is missing" };
      if (unique(data) !== "unique") return { no: "more than one answer" };
      if (aim !== "hard" && !direct(data)) return { no: "not direct" };
      if (aim === "hard" && direct(data)) return { no: "direct" };
      if (!lines.every((_, i) => needed(data, i))) {
        return { no: "a line not needed" };
      }
      const two = together(data);
      return {
        data,
        effort: effortFrom(data, two),
        facts: {
          shapes: count,
          "lines before the asked one that multiply": timesOf({
            ...data,
            lines: texts.slice(0, -1),
          }),
          "asked line multiplies": asked.includes("×") ? 1 : 0,
          "times two lines are needed": two,
          "greatest number of a line": Math.max(
            answer,
            ...lines.map(({ value }) => value),
          ),
        },
      };
    },
    same(data) {
      const d = data as AnswerData;
      const shapes = shapesOf(d);
      const texts = orders([...LETTERS].slice(0, shapes.length)).map(
        (names) => {
          const to = new Map(shapes.map((s, i) => [s, names[i]]));
          const lines = d.lines.map((line) =>
            line
              .replace(/[A-F]/g, (s) => to.get(s) ?? s)
              .split(" = ")
              .map(settled)
              .join(" = "),
          );
          return canonical([lines.slice(0, -1).sort(), lines.at(-1)]);
        },
      );
      return texts.sort()[0];
    },
    effortOf,
  };
}
