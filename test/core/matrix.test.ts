import { describe, expect, it } from "vitest";
import e01 from "../../levels/matrix/mx-e01.json";
import h01 from "../../levels/matrix/mx-h01.json";
import m01 from "../../levels/matrix/mx-m01.json";
import type { Level } from "../../src/core/level.ts";
import {
  direct,
  schema,
  solution,
  unique,
  verify,
} from "../../src/core/types/matrix.ts";
import type { Figure, Question } from "../../src/core/types/matrix-sim.ts";
import { rulesOf } from "../../src/core/types/matrix-solve.ts";

const level = (data: unknown) => ({ data }) as unknown as Level;
/** A round of the same question, long enough for the schema. */
const round = (q: unknown) => ({ questions: [q, q, q] });
const figures = (make: (row: number, col: number) => Figure): Figure[] =>
  Array.from({ length: 9 }, (_, i) => make(Math.floor(i / 3), i % 3));

const SHAPES = ["circle", "square", "triangle"] as const;
const shapeFill = figures((row, fill) => ({
  shape: SHAPES[row] ?? "circle",
  fill,
}));
/** Shape by row, filling by column: the full triangle is missing. */
const FIGURES: Question = {
  kind: "figure",
  cells: shapeFill.slice(0, 8),
  options: [2, 5, 7, 3, 6, 8].map((i) => shapeFill[i] as Figure),
  answer: 5,
};
/** The first picture without the dots of the second. */
const DOTS: Question = {
  kind: "dots",
  cells: ["..**", "*..*", "..*.", "****", "*...", ".***", "****", ".*.*"],
  options: ["***.", "..*.", "*.*.", "*...", "*.**", "...."],
  answer: 2,
};

describe("matrix verify", () => {
  it.each([e01, m01, h01])("accepts the solution of $id only", (l) => {
    const picks = solution(l.data)?.picks ?? [];
    const ok = (list: number[]) => verify(level(l.data), { picks: list }).ok;
    expect(ok(picks)).toBe(true);
    expect(ok(picks.slice(1))).toBe(false);
    for (const [i, pick] of picks.entries())
      expect(ok(picks.map((p, j) => (j === i ? (pick + 1) % 6 : p)))).toBe(
        false,
      );
  });
});

describe("matrix rules", () => {
  it("lead to one picture in every level, by plain rules on easy", () => {
    const all = [e01, m01, h01].map((l) => l.data);
    expect(all.map(unique)).toEqual(["unique", "unique", "unique"]);
    expect(all.map(direct)).toEqual([true, false, false]);
  });

  it("solve a figure and a dot question of the usual kind", () => {
    expect(unique(round(FIGURES))).toBe("unique");
    expect(unique(round(DOTS))).toBe("unique");
    expect(rulesOf(DOTS)).toMatchObject([{ axis: "rows", kind: "first" }]);
    expect(unique(round({ ...FIGURES, answer: 0 }))).toBe("none");
  });

  it("refuse rows and columns that lead to different pictures", () => {
    // Rows: the difference, so 1. Columns: the sum, so 3.
    const circles = (list: number[]): Figure[] =>
      list.map((count) => ({ shape: "circle", count }));
    const q: Question = {
      kind: "figure",
      cells: circles([2, 1, 1, 1, 3, 2, 3, 4]),
      options: circles([1, 3, 2, 4, 5, 6]),
      answer: 0,
    };
    expect(unique(round(q))).toBe("multiple");
    // No rule of the list at all.
    const none = circles([1, 5, 2, 4, 2, 9, 1, 7]);
    expect(unique(round({ ...q, cells: none }))).toBe("none");
  });
});

describe("matrix schema", () => {
  const ok = (patch: object) =>
    schema.safeParse(round({ ...FIGURES, ...patch })).success;
  const put = (i: number, cell: object) => [
    ...FIGURES.cells.slice(0, i),
    cell,
    ...FIGURES.cells.slice(i + 1),
  ];

  it("refuses equal options, a turned circle and mixed properties", () => {
    expect(ok({})).toBe(true);
    const { options } = FIGURES;
    expect(ok({ options: [options[1], ...options.slice(1)] })).toBe(false);
    expect(ok({ cells: put(0, { shape: "circle", turn: 2 }) })).toBe(false);
    expect(ok({ cells: put(0, { shape: "circle" }) })).toBe(false);
    expect(ok({ cells: put(0, { shape: "arrow", fill: 0 }) })).toBe(false);
    expect(ok({ cells: put(0, { shape: "circle", fill: 3 }) })).toBe(false);
    expect(ok({ answer: 6 })).toBe(false);
  });

  it("refuses broken rounds and never throws", () => {
    for (const bad of [null, [], { questions: [] }, round(null), round({})]) {
      expect(schema.safeParse(bad).success).toBe(false);
      expect(unique(bad)).toBe("none");
      expect(solution(bad)).toBeNull();
    }
  });
});
