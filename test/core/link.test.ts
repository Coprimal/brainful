import { describe, expect, it } from "vitest";
import e01 from "../../levels/link/x-e01.json";
import h01 from "../../levels/link/x-h01.json";
import m01 from "../../levels/link/x-m01.json";
import type { Level } from "../../src/core/level.ts";
import {
  direct,
  schema,
  solution,
  unique,
  verify,
} from "../../src/core/types/link.ts";
import { type Line, levelProblem } from "../../src/core/types/link-sim.ts";
import { search } from "../../src/core/types/link-solve.ts";

const dot = (x: number, y: number) => ({ x, y });
/** Four rows, each a pair at its two ends: straight lines fill it. */
const ROWS = {
  w: 4,
  h: 4,
  pairs: [0, 1, 2, 3].map((y) => ({ a: dot(0, y), b: dot(3, y) })),
};
const rowsOf = (): Line[] =>
  ROWS.pairs.map(({ a }) => [0, 1, 2, 3].map((x) => [x, a.y]));
/** One long way between two pairs of corners, more than one of them. */
const MANY = {
  w: 4,
  h: 4,
  pairs: [
    { a: dot(0, 0), b: dot(3, 0) },
    { a: dot(0, 3), b: dot(3, 3) },
  ],
};

const levelOf = (data: unknown) => ({ data }) as unknown as Level;
const reason = (paths: unknown) => verify(levelOf(ROWS), { paths }).reason;

describe("link rules", () => {
  it("accepts the solution of every level, which has no other", () => {
    for (const { data } of [e01, m01, h01]) {
      expect(verify(levelOf(data), solution(data)).ok).toBe(true);
      expect(unique(data)).toBe("unique");
    }
  });

  it("refuses lines that meet, jump, miss a dot or leave a cell", () => {
    expect(reason(rowsOf())).toBeUndefined();
    const change = (i: number, line: Line) => {
      const paths = rowsOf();
      paths[i] = line;
      return reason(paths);
    };
    // Down into the next row and back up.
    expect(
      change(0, [
        [0, 0],
        [1, 0],
        [1, 1],
        [2, 1],
        [2, 0],
        [3, 0],
      ]),
    ).toBe("meet");
    expect(
      change(0, [
        [0, 0],
        [1, 1],
        [2, 0],
        [3, 0],
      ]),
    ).toBe("step");
    expect(change(0, [...(rowsOf()[0] as Line)].reverse())).toBe("ends");
    expect(change(0, (rowsOf()[0] as Line).slice(0, 3))).toBe("ends");
    expect(change(0, [])).toBe("bad-lines");
    expect(reason(rowsOf().slice(1))).toBe("bad-lines");
    expect(reason([[[0, 9]]])).toBe("invalid-submission");
    // Both joined the short way: the rows between stay empty.
    const [top, , , bottom] = rowsOf();
    expect(verify(levelOf(MANY), { paths: [top, bottom] }).reason).toBe(
      "empty",
    );
  });

  it("finds the second answer of a board that has two", () => {
    expect(unique(MANY)).toBe("multiple");
    expect(verify(levelOf(MANY), solution(MANY)).ok).toBe(true);
  });

  it("never calls it when the budget runs out", () => {
    const { lines, spent } = search(h01.data, 2, 5);
    expect(spent).toBe(true);
    expect(lines.length).toBeLessThan(2);
  });

  it("has no answer when a pair is walled in", () => {
    const pairs = [
      { a: dot(0, 0), b: dot(3, 3) },
      { a: dot(1, 0), b: dot(0, 1) },
    ];
    const data = { w: 4, h: 4, pairs };
    expect(unique(data)).toBe("none");
    expect(solution(data)).toBeNull();
  });

  it("refuses a level that is no clean board", () => {
    expect(levelProblem(ROWS)).toBeUndefined();
    const [p] = ROWS.pairs;
    for (const data of [
      null,
      { ...ROWS, w: 3 },
      { ...ROWS, h: 8 },
      { ...ROWS, w: 4.5 },
      { ...ROWS, pairs: [p] },
      { ...ROWS, pairs: [p, p] },
      { ...ROWS, pairs: [p, null] },
      { ...ROWS, pairs: [p, { a: dot(0, 1), b: dot(4, 1) }] },
    ]) {
      expect(levelProblem(data)).toBeTypeOf("string");
      expect(schema.safeParse(data).success).toBe(false);
    }
  });

  it("calls a level direct when each step is forced and no line goes round", () => {
    expect(direct(e01.data)).toBe(true);
    expect(direct(m01.data)).toBe(false);
    expect(direct(h01.data)).toBe(false);
  });
});
