import { describe, expect, it } from "vitest";
import e01 from "../../levels/slice/sl-e01.json";
import h01 from "../../levels/slice/sl-h01.json";
import m01 from "../../levels/slice/sl-m01.json";
import type { Level } from "../../src/core/level.ts";
import {
  direct,
  schema,
  seen,
  solution,
  unique,
  verify,
} from "../../src/core/types/slice.ts";
import {
  areaOf,
  type Cut,
  levelProblem,
  shapeOf,
} from "../../src/core/types/slice-sim.ts";
import { APART, shapeDistance } from "../../src/core/types/slice-solve.ts";

const level = (data: unknown) => ({ data }) as unknown as Level;
const LEVELS = [e01, m01, h01];
const cube = (...[x, y, z, d]: [number, number, number, number]) =>
  shapeOf("cube", { n: [x, y, z], d } as Cut);

describe("slice verify", () => {
  it.each(LEVELS)("accepts the solution of $id only", (l) => {
    const picks = solution(l.data)?.picks ?? [];
    const ok = (list: number[]) => verify(level(l.data), { picks: list }).ok;
    expect(ok(picks)).toBe(true);
    expect(ok(picks.slice(1))).toBe(false);
    for (const [i, n] of picks.entries())
      expect(ok(picks.map((x, j) => (j === i ? (n + 1) % 4 : x)))).toBe(false);
  });
});

describe("slice cuts", () => {
  it("knows the shapes of a cube's cuts", () => {
    expect(cube(0, 0, 1, 0)).toHaveLength(4);
    expect(areaOf(cube(0, 0, 1, 0))).toBeCloseTo(4);
    expect(cube(1, 1, 1, 1.1)).toHaveLength(3);
    const hexagon = cube(1, 1, 1, 0);
    expect(hexagon).toHaveLength(6);
    expect(areaOf(hexagon)).toBeCloseTo(3 * Math.sqrt(3));
    // Through two edges aslant: its points come out with rounding errors.
    expect(areaOf(cube(1, 1, 0, 0.35))).toBeCloseTo(4 * (Math.SQRT2 - 0.35));
  });

  it("takes a shape for the same whatever its size and turn", () => {
    const small = cube(1, 1, 1, 1.3);
    const turned = cube(1, 1, 1, 1).map(({ x, y }) => ({ x: -y, y: x }));
    expect(shapeDistance(small, turned)).toBeLessThan(0.02);
    expect(shapeDistance(cube(0, 0, 1, 0), cube(1, 1, 1, 0))).toBeGreaterThan(
      APART,
    );
  });
});

describe("slice levels", () => {
  it("fit the schema, and only the easy one needs no thinking", () => {
    for (const { data } of LEVELS) {
      expect(schema.safeParse(data).success).toBe(true);
      expect(unique(data)).toBe("unique");
      expect(seen(data)).toBe("home");
    }
    expect(LEVELS.map((l) => direct(l.data))).toEqual([true, false, false]);
  });

  it("are refused with two equal options, also turned", () => {
    const rows = structuredClone(e01.data.rows) as { wrong: unknown[] }[];
    // The first cut is a circle, and so is any other level one.
    if (rows[0]) rows[0].wrong[0] = { solid: "cone", n: [0, 0, 1], d: 0.2 };
    expect(levelProblem({ rows })).toBeNull();
    expect(unique({ rows })).toBe("multiple");
    const triangles = {
      solid: "cube",
      cut: { n: [1, 1, 1], d: 1.1 },
      wrong: [
        { n: [-1, 1, 1], d: 1.2 },
        { n: [0, 0, 1], d: 0 },
        { solid: "sphere", n: [0, 0, 1], d: 0 },
      ],
      at: 0,
    };
    expect(unique({ rows: [triangles, ...rows.slice(1)] })).toBe("multiple");
  });

  it("are refused when they ask the same cut twice, however it is written", () => {
    const { rows } = h01.data;
    const twice = (n: number[], d: number) =>
      levelProblem({
        rows: [
          { ...rows[1], cut: { n: [1, 1, 1], d: 0.4 } },
          { ...rows[1], cut: { n, d } },
          rows[0],
        ],
      });
    expect(twice([-2, -2, -2], -0.4)).toBe("equal-rows");
    expect(twice([1, 1, 1], -0.4)).toBeNull();
  });

  it("are refused when a plane misses the solid or only lies on it", () => {
    const row = e01.data.rows[0];
    const cut = (d: number) =>
      levelProblem({
        rows: [
          { ...row, solid: "cube", cut: { n: [0, 0, 1], d } },
          ...e01.data.rows.slice(1),
        ],
      });
    expect(cut(0.5)).toBeNull();
    expect(cut(1)).toBe("no-cut");
    expect(cut(2)).toBe("no-cut");
  });
});
