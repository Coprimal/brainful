import { describe, expect, it } from "vitest";
import e01 from "../../levels/cubes/cb-e01.json";
import h01 from "../../levels/cubes/cb-h01.json";
import m01 from "../../levels/cubes/cb-m01.json";
import type { Level } from "../../src/core/level.ts";
import {
  direct,
  schema,
  seen,
  solution,
  verify,
} from "../../src/core/types/cubes.ts";
import {
  answerOf,
  type Hole,
  levelProblem,
  type Row,
} from "../../src/core/types/cubes-sim.ts";

const level = (data: unknown) => ({ data }) as unknown as Level;
const FULL = ["333", "333", "333"];
const OTHERS: Row[] = [
  { kind: "stack", heights: ["1"] },
  { kind: "stack", heights: ["2"] },
];
const problem = (row: unknown) => levelProblem({ rows: [row, ...OTHERS] });
const drilled = (...holes: Hole[]): Row => ({
  kind: "drilled",
  size: 3,
  holes,
});

describe("cubes verify", () => {
  it.each([e01, m01, h01])("accepts the solution of $id only", (l) => {
    const numbers = solution(l.data)?.numbers ?? [];
    const ok = (list: number[]) => verify(level(l.data), { numbers: list }).ok;
    expect(ok(numbers)).toBe(true);
    expect(ok(numbers.slice(1))).toBe(false);
    for (const [i, n] of numbers.entries())
      expect(ok(numbers.map((x, j) => (j === i ? n + 1 : x)))).toBe(false);
  });
});

describe("cubes counting", () => {
  it("knows how many painted sides the cubes of a full box have", () => {
    const painted = (sides: number) =>
      answerOf({ kind: "painted", heights: FULL, sides });
    expect([3, 2, 1, 0].map(painted)).toEqual([8, 12, 6, 1]);
  });

  it("takes a cube where two holes cross away once", () => {
    const x: Hole = { axis: "x", a: 1, b: 1 };
    const y: Hole = { axis: "y", a: 1, b: 1 };
    expect(answerOf(drilled(x))).toBe(24);
    expect(answerOf(drilled(x, y))).toBe(27 - 5);
    // y = 0 and z = 2; x = 0 and y = 0: they meet in the corner (0, 0, 2).
    const [side, down]: Hole[] = [
      { axis: "x", a: 0, b: 2 },
      { axis: "z", a: 0, b: 0 },
    ];
    expect(answerOf(drilled(side as Hole, down as Hole))).toBe(27 - 5);
  });
});

describe("cubes levels", () => {
  it("fit the schema, and only the easy one needs no thinking", () => {
    const all = [e01, m01, h01].map((l) => l.data);
    for (const data of all) expect(schema.safeParse(data).success).toBe(true);
    expect(all.map(direct)).toEqual([true, false, false]);
    expect(all.map(seen)).toEqual(["home", "turned", "turned"]);
  });

  it("never hide a place from all four sides", () => {
    const rows = (heights: string[]) => [{ kind: "stack", heights }, ...OTHERS];
    expect(seen({ rows: rows(["333", "303", "333"]) })).toBe("never");
    expect(seen({ rows: rows(["333", "333", "303"]) })).not.toBe("never");
  });

  it("are refused when a question has no clear number", () => {
    expect(problem({ kind: "missing", heights: ["22", "22"] })).toBe(
      "nothing-to-count",
    );
    expect(problem({ kind: "missing", heights: ["210", "110"] })).toBe(
      "bare-edge",
    );
    expect(problem({ kind: "missing", heights: ["21", "11"] })).toBeNull();
    const hole: Hole = { axis: "z", a: 0, b: 2 };
    expect(problem(drilled(hole, { ...hole }))).toBe("equal-holes");
    expect(problem(drilled({ ...hole, b: 3 }))).toBe("hole");
    expect(problem({ kind: "stack", heights: ["12", "1"] })).toBe("heights");
  });
});
