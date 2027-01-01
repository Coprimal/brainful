// Makes boards of Sum Hunt: random digits, and as the target the sum of one of
// their rectangles. A board is kept when all rectangles with that sum are what
// the recipe wants.
import { canonical } from "../../src/core/canonical.ts";
import type { Ranked } from "../../src/core/level.ts";
import type { Rect } from "../../src/core/rect.ts";
import { direct, type SumsData } from "../../src/core/types/sums.ts";
import {
  allRects,
  findsOf,
  levelProblem,
  sumOf,
} from "../../src/core/types/sums-sim.ts";
import { TURNS, turnRows } from "../../src/core/vary.ts";
import type { Generator } from "../level-generator.ts";

type Range = readonly [least: number, most: number];

/** What the boards of an aim are like. */
type Shape = {
  /** Cells along each side. */
  side: number;
  finds: Range;
  /** The least and the most cells of a find. */
  cells: Range;
  /** How many finds are 2 cells wide and high or more. */
  wide: Range;
};

const SHAPES: Readonly<Record<Ranked, Shape>> = {
  easy: { side: 3, finds: [2, 3], cells: [2, 3], wide: [0, 0] },
  medium: { side: 4, finds: [3, 4], cells: [2, 6], wide: [1, 1] },
  // Most of them wide: checked beside these.
  hard: { side: 6, finds: [6, 8], cells: [2, 9], wide: [4, 8] },
};

const isWide = ({ w, h }: Rect): boolean => w > 1 && h > 1;
const inRange = (n: number, [least, most]: Range) => n >= least && n <= most;

function effortOf(data: unknown): number {
  const finds = findsOf(data as SumsData);
  const cells = finds.reduce((sum, { w, h }) => sum + w * h, 0);
  return 100 * finds.length + 20 * cells + 50 * finds.filter(isWide).length;
}

export function maker(): Generator {
  return {
    make(next, aim) {
      const shape = SHAPES[aim];
      const draw = (least: number, most: number) =>
        least + Math.floor(next() * (most - least + 1));
      const rows = Array.from({ length: shape.side }, () =>
        Array.from({ length: shape.side }, () => draw(1, 9)).join(""),
      );
      const board: SumsData = { rows, target: 0 };
      // The target is the sum of a rectangle as this aim wants them.
      const wanted = allRects(board).filter(
        (r) =>
          inRange(r.w * r.h, shape.cells) && isWide(r) === shape.wide[0] > 0,
      );
      const from = wanted[draw(0, wanted.length - 1)];
      const data: SumsData = { rows, target: sumOf(board, from) };
      if (levelProblem(data)) return { no: "too few or too many finds" };
      const finds = findsOf(data);
      const wide = finds.filter(isWide).length;
      if (!inRange(finds.length, shape.finds)) return { no: "number of finds" };
      if (!finds.every((r) => inRange(r.w * r.h, shape.cells))) {
        return { no: "size of a find" };
      }
      if (!inRange(wide, shape.wide)) return { no: "wide finds" };
      if (aim === "hard" && wide * 2 <= finds.length) {
        return { no: "most not wide" };
      }
      if (aim === "easy" && !direct(data)) return { no: "not direct" };
      return {
        data,
        effort: effortOf(data),
        facts: {
          side: shape.side,
          finds: finds.length,
          "cells of the smallest find": Math.min(
            ...finds.map((r) => r.w * r.h),
          ),
          "cells of the largest find": Math.max(...finds.map((r) => r.w * r.h)),
          "finds 2 cells wide and high": wide,
        },
      };
    },
    same(data) {
      const { rows, target } = data as SumsData;
      const turns = TURNS.map((turn) =>
        canonical({ rows: turnRows(rows, turn), target }),
      );
      return turns.sort()[0];
    },
    effortOf,
  };
}
