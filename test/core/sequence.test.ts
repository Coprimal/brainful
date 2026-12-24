import { describe, expect, it } from "vitest";
import e01 from "../../levels/sequence/sq-e01.json";
import h01 from "../../levels/sequence/sq-h01.json";
import m01 from "../../levels/sequence/sq-m01.json";
import type { Level } from "../../src/core/level.ts";
import {
  direct,
  schema,
  solution,
  unique,
  verify,
} from "../../src/core/types/sequence.ts";
import { fits, KINDS, ruleOf } from "../../src/core/types/sequence-solve.ts";

const level = (data: unknown) => ({ data }) as unknown as Level;
/** The next numbers the rules lead to. */
const nexts = (...shown: number[]) => [
  ...new Set(fits(shown).map((f) => f.next)),
];
const add = (from: number) => ({
  shown: [0, 1, 2, 3, 4].map((i) => from + 2 * i),
  next: from + 10,
});

describe("sequence verify", () => {
  it.each([e01, m01, h01])("accepts the solution of $id only", (l) => {
    const numbers = solution(l.data)?.numbers ?? [];
    const ok = (list: number[]) => verify(level(l.data), { numbers: list }).ok;
    expect(ok(numbers)).toBe(true);
    expect(ok(numbers.slice(1))).toBe(false);
    for (const [i, n] of numbers.entries())
      expect(ok(numbers.map((x, j) => (j === i ? n + 1 : x)))).toBe(false);
  });
});

describe("sequence rules", () => {
  it("lead to one number in every row, by plain rules on easy", () => {
    const all = [e01, m01, h01].map((l) => l.data);
    expect(all.map(unique)).toEqual(["unique", "unique", "unique"]);
    expect(all.map(direct)).toEqual([true, false, false]);
  });

  it("find squares and the sum of the two before, and see two answers", () => {
    // Doubled, or "times 2 and plus 2 in turn".
    expect(nexts(1, 2, 4, 8)).toEqual([16, 10]);
    expect(nexts(1, 4, 9, 16, 25)).toEqual([36]);
    expect(nexts(1, 1, 2, 3, 5, 8)).toEqual([13]);
  });

  it("are each met in a row of their own", () => {
    const rows: Record<(typeof KINDS)[number], number[]> = {
      add: [30, 26, 22, 18, 14],
      times: [96, 48, 24, 12, 6],
      grow: [40, 31, 23, 16, 10],
      turns: [2, 7, 5, 10, 8],
      sum: [1, 4, 5, 9, 14],
      timesAdd: [2, 7, 22, 67, 202],
      stepsTimes: [50, 53, 59, 71, 95],
      timesTurns: [1, 5, 10, 14, 28, 32],
      mixed: [3, 20, 5, 17, 7, 14, 9],
      turns3: [2, 3, 6, 8, 9, 12, 14],
    };
    const next = [10, 3, 5, 13, 23, 607, 143, 64, 11, 15];
    expect(KINDS.map((kind) => ruleOf(rows[kind])?.kind)).toEqual(KINDS);
    expect(KINDS.map((kind) => nexts(...rows[kind]))).toEqual(
      next.map((n) => [n]),
    );
  });

  it("refuse a wrong next number, and a row with two or no answers", () => {
    const round = (row: object) => ({ rows: [row, add(1), add(2)] });
    expect(unique(round(add(3)))).toBe("unique");
    expect(unique(round({ ...add(3), next: 14 }))).toBe("none");
    expect(unique(round({ shown: [1, 5, 2, 9, 4], next: 3 }))).toBe("none");
    // Times 3 and plus 6 in turn (153), or plus 6, 6, 30 over and over (57).
    const two = [3, 9, 15, 45, 51];
    expect(unique(round({ shown: two, next: 153 }))).toBe("multiple");
  });
});

describe("sequence schema", () => {
  it("refuses broken rounds and never throws", () => {
    const rows = [add(1), add(2), add(3)];
    const ok = (row: object) =>
      schema.safeParse({ rows: [...rows.slice(1), row] }).success;
    expect(ok(add(1))).toBe(true);
    expect(ok(add(2))).toBe(false); // the same row twice
    expect(ok({ shown: [1, 2, 3, 4], next: 5 })).toBe(false);
    expect(ok({ shown: [7, 7, 7, 7, 7], next: 7 })).toBe(false);
    expect(ok({ shown: [4, 3, 2, 1, 0], next: -1 })).toBe(false);
    expect(ok({ shown: [600, 700, 800, 900, 1000], next: 1 })).toBe(false);
    for (const bad of [null, [], { rows: [] }, { rows: [null, {}, 1] }]) {
      expect(schema.safeParse(bad).success).toBe(false);
      expect(unique(bad)).toBe("none");
      expect(direct(bad)).toBe(false);
      expect(solution(bad)).toBeNull();
    }
  });
});
