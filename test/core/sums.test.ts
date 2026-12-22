import { describe, expect, it } from "vitest";
import e01 from "../../levels/sums/u-e01.json";
import h01 from "../../levels/sums/u-h01.json";
import m01 from "../../levels/sums/u-m01.json";
import type { Level } from "../../src/core/level.ts";
import { direct, schema, solution, verify } from "../../src/core/types/sums.ts";
import { findsOf, levelProblem } from "../../src/core/types/sums-sim.ts";

// Target 5: the 2 + 3 and 3 + 2 share a cell, and the 5 stands alone.
const DATA = { rows: ["232", "151", "999"], target: 5 };
const RECTS = [
  { x: 0, y: 0, w: 2, h: 1 },
  { x: 1, y: 0, w: 2, h: 1 },
  { x: 1, y: 1, w: 1, h: 1 },
];
const [A, B, C] = RECTS as [
  (typeof RECTS)[0],
  (typeof RECTS)[0],
  (typeof RECTS)[0],
];

const levelOf = (data: unknown) => ({ data }) as unknown as Level;
const reason = (rects: unknown) => verify(levelOf(DATA), { rects }).reason;

describe("sums rules", () => {
  it("finds every rectangle, a single cell and an overlap among them", () => {
    expect(findsOf(DATA)).toEqual(RECTS);
  });

  it("accepts the solution of every level, in any order", () => {
    for (const { data } of [e01, m01, h01]) {
      const found = solution(data);
      expect(verify(levelOf(data), found).ok).toBe(true);
      expect(
        verify(levelOf(data), { rects: [...(found?.rects ?? [])].reverse() })
          .ok,
      ).toBe(true);
    }
  });

  it("refuses a set with one missing, one twice or one with another sum", () => {
    expect(reason([A, B, C])).toBeUndefined();
    expect(reason([A, B])).toBe("missing");
    expect(reason([])).toBe("missing");
    expect(reason([A, B, B])).toBe("twice");
    expect(reason([A, B, { x: 0, y: 1, w: 2, h: 1 }])).toBe("sum");
    expect(reason([A, B, { x: 2, y: 2, w: 2, h: 1 }])).toBe("out-of-board");
    expect(reason([A, B, { ...C, found: true }])).toBe("invalid-submission");
  });

  it("refuses a level that is no clean board, or hides too few or too many", () => {
    expect(levelProblem(DATA)).toBeUndefined();
    for (const data of [
      null,
      { rows: ["232", "151"], target: 5 },
      { rows: ["232", "15", "999"], target: 5 },
      { rows: ["232", "101", "999"], target: 5 },
      { rows: ["232", "151", "999"], target: 1.5 },
      { rows: ["232", "151", "999"], target: 8 },
      { rows: ["111", "111", "111"], target: 1 },
    ]) {
      expect(levelProblem(data)).toBeTypeOf("string");
      expect(schema.safeParse(data).success).toBe(false);
    }
  });

  it("calls a level direct when a look along rows and columns is enough", () => {
    expect(direct(e01.data)).toBe(true);
    expect(direct(m01.data)).toBe(false);
    expect(direct(h01.data)).toBe(false);
    expect(direct(DATA)).toBe(false);
  });
});
