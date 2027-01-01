// Makes boards of Number Pyramid: random blocks, the targets from rows of three
// of them, and then the sets of three that give each target are counted.
import { canonical } from "../../src/core/canonical.ts";
import type { Ranked } from "../../src/core/level.ts";
import { direct, type PyramidData } from "../../src/core/types/pyramid.ts";
import { blocksOf, fits, totalOf } from "../../src/core/types/pyramid-sim.ts";
import { complete, rowsFor } from "../../src/core/types/pyramid-solve.ts";
import { shuffler } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";

type Range = readonly [least: number, most: number];

/** The type's own prompts, by the number of targets. */
const PROMPTS = [
  "Pick three blocks that make the target.",
  "Make both targets. Each block is used only once.",
  "Make all three targets. Each block is used only once.",
];

const plain = ["+", "-"].flatMap((op) =>
  [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `${op}${n}`),
);
const TIMES = ["x2", "x3"];

/** What the boards of an aim are like. */
type Shape = {
  blocks: 6 | 10;
  targets: number;
  /** Blocks that multiply. */
  times: Range;
  /** The sets of three blocks that give each target. */
  sets: Range;
};

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  easy: { blocks: 6, targets: 1, times: [0, 0], sets: [2, 4] },
  medium: { blocks: 6, targets: 2, times: [1, 2], sets: [1, 1] },
  hard: { blocks: 10, targets: 3, times: [2, 3], sets: [3, 6] },
};

/** The sets of three blocks, as bits, that give each target. */
const setsOf = (d: PyramidData): number[][] => {
  const blocks = blocksOf(d);
  return d.targets.map((target) =>
    rowsFor(blocks, target).map((row) =>
      row.reduce((mask, i) => mask | (1 << i), 0),
    ),
  );
};

/** The sets for one target after which the others can't all be made. */
function spoiling(sets: readonly (readonly number[])[]): number {
  const fill = (left: number[], taken: number): boolean => {
    const [t, ...rest] = left;
    if (t === undefined) return true;
    return sets[t].some((m) => !(m & taken) && fill(rest, taken | m));
  };
  return sets.reduce((sum, own, t) => {
    const others = sets.flatMap((_, k) => (k === t ? [] : k));
    return sum + own.filter((mask) => !fill(others, mask)).length;
  }, 0);
}

const effortFrom = (d: PyramidData, spoil: number): number =>
  100 * d.blocks.length +
  600 * (d.targets.length - 1) +
  Math.round(100 * Math.log2(1 + spoil));

const effortOf = (data: unknown): number =>
  effortFrom(data as PyramidData, spoiling(setsOf(data as PyramidData)));

export function maker(): Generator {
  return {
    make(next, aim) {
      const shape = SHAPES[aim];
      const draw = (least: number, most: number) =>
        least + Math.floor(next() * (most - least + 1));
      const shuffled = shuffler(next);
      const times = draw(...shape.times);
      const blocks = shuffled([
        ...Array.from(
          { length: shape.blocks - times },
          () => plain[draw(0, plain.length - 1)],
        ),
        ...Array.from({ length: times }, () => TIMES[draw(0, 1)]),
      ]);
      // Every target is what some row of blocks of its own gives.
      const parsed = blocksOf({ blocks, targets: [] });
      const order = shuffled([...parsed.keys()]);
      const targets: number[] = [];
      for (let t = 0; t < shape.targets; t++) {
        const three = order.slice(3 * t, 3 * t + 3);
        const first = three.findIndex((i) => fits(parsed[i], 0));
        if (first < 0) return { no: "no row begins with +" };
        const row = [three[first], ...three.filter((_, k) => k !== first)];
        const total = totalOf(parsed, row) ?? 0;
        if (total < 1 || total > 99) return { no: "target out of range" };
        targets.push(total);
      }
      if (new Set(targets).size < targets.length)
        return { no: "targets alike" };

      const data: PyramidData = { blocks, targets };
      const sets = setsOf(data);
      const counts = sets.map((s) => s.length);
      const [least, most] = shape.sets;
      if (counts.some((n) => n < least || n > most)) {
        return { no: "sets of a target" };
      }
      const spoil = spoiling(sets);
      const picks = counts.reduce((a, b) => a + b, 0);
      if (aim === "medium") {
        // One of the two can only be made with a block that multiplies.
        const needs = sets.filter(([set]) =>
          parsed.some((b, i) => b.op === "x" && set & (1 << i)),
        );
        if (needs.length === 0) return { no: "no x needed" };
      }
      if (aim === "hard" && spoil * 2 <= picks) {
        return { no: "few picks spoil" };
      }
      if (aim === "easy" && !direct(data)) return { no: "not direct" };
      if (!complete(data, [])) return { no: "no solution" };
      return {
        data,
        effort: effortFrom(data, spoil),
        prompt: PROMPTS[targets.length - 1],
        facts: {
          blocks: blocks.length,
          targets: targets.length,
          "blocks that multiply": times,
          "fewest sets of a target": Math.min(...counts),
          "most sets of a target": Math.max(...counts),
          "picks that spoil another target": spoil,
          "picks in all": picks,
        },
      };
    },
    same(data) {
      const { blocks, targets } = data as PyramidData;
      return canonical({
        blocks: [...blocks].sort(),
        targets: [...targets].sort((a, b) => a - b),
      });
    },
    effortOf,
  };
}
