// Makes boards of Weights: each loose weight is first put on a pan, and the
// fixed weights are then chosen so that every scale is level.
import { canonical } from "../../src/core/canonical.ts";
import type { Ranked } from "../../src/core/level.ts";
import {
  direct,
  exam,
  type ScalesData,
  solution,
} from "../../src/core/types/scales.ts";
import { sumsOf } from "../../src/core/types/scales-sim.ts";
import { shuffler } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";

type Range = readonly [least: number, most: number];

/** What the boards of an aim are like. */
type Shape = {
  scales: number;
  /** Loose weights. */
  pool: Range;
  /** The heaviest weight. */
  most: number;
  /** The least scales that need a loose weight on both pans. */
  both: number;
};

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  easy: { scales: 1, pool: [3, 4], most: 10, both: 0 },
  medium: { scales: 2, pool: [4, 5], most: 10, both: 0 },
  hard: { scales: 3, pool: [6, 7], most: 12, both: 1 },
};

/**
 * The fewest scales with loose weights on both pans, over all ways to use up
 * the pool; Infinity when there is none.
 */
function bothPans(d: ScalesData): number {
  const lean = sumsOf(d, []).map(([left, right]) => right - left);
  /** Per scale, the pans that got a loose weight: 1 left, 2 right. */
  const used = d.scales.map(() => 0);
  let best = Number.POSITIVE_INFINITY;
  const go = (k: number, spare: number) => {
    const both = used.filter((pans) => pans === 3).length;
    if (both >= best) return;
    if (lean.reduce((sum, n) => sum + Math.abs(n), 0) > spare) return;
    const n = d.pool[k];
    if (n === undefined) {
      best = both;
      return;
    }
    for (let scale = 0; scale < lean.length; scale++)
      for (const pan of [1, 2]) {
        const [was, add] = [used[scale], pan === 1 ? -n : n];
        used[scale] = was | pan;
        lean[scale] += add;
        go(k + 1, spare - n);
        used[scale] = was;
        lean[scale] -= add;
      }
  };
  go(
    0,
    d.pool.reduce((sum, n) => sum + n, 0),
  );
  return best;
}

const effortFrom = (d: ScalesData, both: number): number =>
  100 * d.pool.length + 200 * d.scales.length + 150 * both;

function effortOf(data: unknown): number {
  const d = data as ScalesData;
  return effortFrom(d, bothPans(d));
}

export function maker(): Generator {
  return {
    make(next, aim) {
      const shape = SHAPES[aim];
      const draw = (least: number, most: number) =>
        least + Math.floor(next() * (most - least + 1));
      const count = draw(...shape.pool);
      const pool = Array.from({ length: count }, () => draw(1, shape.most));
      // Else the same number lies there again and again.
      if (new Set(pool).size < count - 1) return { no: "weights alike" };

      // Where each weight goes: every scale gets one, the others any.
      const spots = shuffler(next)(
        pool.map((_, k) => (k < shape.scales ? k : draw(0, shape.scales - 1))),
      );
      /** What the loose weights add to the right of each scale. */
      const lean = Array<number>(shape.scales).fill(0);
      for (const [k, scale] of spots.entries()) {
        lean[scale] += next() < 0.5 ? -pool[k] : pool[k];
      }

      const scales: ScalesData["scales"] = [];
      for (const loose of lean) {
        // Level already: nothing would say that weights are missing there.
        if (loose === 0) return { no: "level at the start" };
        // One pan is drawn, the other one makes up the difference.
        const one = Array.from({ length: draw(1, 2) }, () =>
          draw(1, shape.most),
        );
        const want = one.reduce((sum, n) => sum + n, Math.abs(loose));
        const least = Math.max(1, want - shape.most);
        const first =
          want <= shape.most && next() < 0.5
            ? want
            : draw(least, Math.min(shape.most, want - 1));
        const other = first === want ? [want] : [first, want - first];
        if (other.some((n) => n < 1 || n > shape.most || one.includes(n))) {
          return { no: "pans don't fit" };
        }
        scales.push(
          loose > 0 ? { left: other, right: one } : { left: one, right: other },
        );
      }

      const data: ScalesData = { scales, pool };
      if (aim === "easy" && !direct(data)) return { no: "not direct" };
      const both = bothPans(data);
      if (both < shape.both) return { no: "no scale needs both pans" };
      if (!solution(data)) return { no: "no solution in the budget" };
      return {
        data,
        effort: effortFrom(data, both),
        facts: {
          scales: scales.length,
          "loose weights": count,
          "scales that need both pans": both,
          "greatest weight": Math.max(
            ...pool,
            ...scales.flatMap(({ left, right }) => [...left, ...right]),
          ),
        },
      };
    },
    same(data) {
      const d = data as ScalesData;
      const texts = (exam.turns?.(data) ?? []).map((turn) => {
        const { scales, pool } = exam.vary(d, turn, (list) => [
          ...list,
        ]) as ScalesData;
        const sorted = (list: number[]) => [...list].sort((a, b) => a - b);
        return canonical({
          scales: scales
            .map(({ left, right }) => canonical([sorted(left), sorted(right)]))
            .sort(),
          pool: sorted(pool),
        });
      });
      return texts.sort()[0];
    },
    effortOf,
  };
}
