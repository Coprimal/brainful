import { describe, expect, it } from "vitest";
import type { Level } from "../../src/core/level.ts";
import {
  direct,
  schema,
  solution,
  verify,
} from "../../src/core/types/stroke.ts";
import {
  canFinish,
  levelProblem,
  type StrokeData,
  waysOn,
} from "../../src/core/types/stroke-sim.ts";
import { finish } from "../../src/core/types/stroke-solve.ts";

const level = (data: unknown) => ({ data }) as unknown as Level;
/** A figure from "x,y" dots and pairs of indices. */
const figure = (dots: string, lines: string): StrokeData => ({
  dots: dots.split(" ").map((s) => {
    const [x = 0, y = 0] = s.split(",").map(Number);
    return { x, y };
  }),
  lines: lines
    .split(" ")
    .map((s) => [Number(s[0]), Number(s[1])] as [number, number]),
});

/** A square with both diagonals (they cross) and a roof. */
const HOUSE = figure("0,2 4,2 0,6 4,6 2,0", "01 02 13 23 03 12 04 14");
/** A line in, a diamond with a bar, a line out. */
const CANDY = figure("0,2 1,2 3,0 3,4 5,2 6,2 3,2", "01 12 13 24 34 16 64 45");

/** Every full walk, by trying everything. */
function canBeDrawn(d: StrokeData, walk: number[]): boolean {
  if (walk.length > d.lines.length) return true;
  return waysOn(d, walk).some((n) => canBeDrawn(d, [...walk, n]));
}

describe("stroke verify", () => {
  it("accepts the solution of a figure whose lines cross", () => {
    const s = solution(HOUSE);
    expect(s?.walk).toHaveLength(HOUSE.lines.length + 1);
    expect(verify(level(HOUSE), s)).toEqual({ ok: true });
  });

  it("refuses a line used twice, one left out and a jump", () => {
    const { walk } = solution(HOUSE) as { walk: number[] };
    const reason = (w: unknown) => verify(level(HOUSE), { walk: w }).reason;
    expect(reason([...walk, walk.at(-2)])).toBe("line-twice");
    expect(reason(walk.slice(0, -1))).toBe("lines-left");
    expect(reason([])).toBe("lines-left");
    expect(reason([4, 2])).toBe("no-line");
    expect(reason([0, 9])).toBe("no-line");
    expect(reason([0, 99])).toBe("invalid-submission");
    expect(reason("0123")).toBe("invalid-submission");
  });
});

describe("stroke level guard", () => {
  it("names what is wrong", () => {
    const cases: [string, StrokeData][] = [
      // Four dots with three lines each
      ["no-walk", figure("0,2 4,2 0,6 4,6", "01 02 13 23 03 12")],
      // Two triangles apart
      ["no-walk", figure("0,0 2,0 0,2 4,4 6,4 4,6", "01 12 20 34 45 53")],
      ["line-near-dot", figure("0,0 2,0 4,0", "01 12 20")],
      ["duplicate-line", figure("0,0 2,0", "01 10")],
      ["duplicate-dot", figure("0,0 0,0", "01")],
      ["loose-dot", figure("0,0 2,0 4,4", "01")],
      ["flat", figure("0,0 2,0", "01")],
      ["bad-line", figure("0,0 2,0", "00")],
      ["bad-dot", figure("0,0 7,0", "01")],
    ];
    for (const [problem, data] of cases) {
      expect(levelProblem(data)).toBe(problem);
      expect(schema.safeParse(data).success).toBe(false);
      expect(solution(data)).toBeNull();
    }
    expect(levelProblem(HOUSE)).toBeNull();
    expect(levelProblem(null)).toBe("not-an-object");
  });
});

describe("stroke canFinish", () => {
  it("agrees with trying everything, at every step of every walk", () => {
    let seen = 0;
    const go = (d: StrokeData, walk: number[]) => {
      seen++;
      const can = canBeDrawn(d, walk);
      expect(canFinish(d, walk)).toBe(can);
      expect(finish(d, walk) !== null).toBe(can);
      for (const n of waysOn(d, walk)) go(d, [...walk, n]);
    };
    for (const d of [HOUSE, CANDY]) for (const i of d.dots.keys()) go(d, [i]);
    expect(seen).toBeGreaterThan(500);
  });
});

/** A diamond and a triangle that share a dot. */
const FISH = figure("0,2 2,0 2,4 4,2 6,0 6,4", "01 02 13 23 34 35 45");

describe("stroke direct", () => {
  it("takes any start and wrong turns that show at once", () => {
    expect(direct(FISH)).toBe(true);
    // Only two dots will do as a start
    expect(direct(CANDY)).toBe(false);
    expect(direct(HOUSE)).toBe(false);
    // Anywhere will do, but one can close a triangle and be stuck later
    const long = figure(
      "0,2 0,0 2,0 4,1 6,1 6,3 4,5 2,5",
      "01 12 20 23 34 45 56 67 72",
    );
    expect(levelProblem(long)).toBeNull();
    expect(direct(long)).toBe(false);
  });
});
