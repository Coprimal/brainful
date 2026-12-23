import { describe, expect, it } from "vitest";
import e01 from "../../levels/hanoi/hn-e01.json";
import h01 from "../../levels/hanoi/hn-h01.json";
import m01 from "../../levels/hanoi/hn-m01.json";
import m02 from "../../levels/hanoi/hn-m02.json";
import type { Level } from "../../src/core/level.ts";
import {
  direct,
  schema,
  solution,
  verify,
} from "../../src/core/types/hanoi.ts";
import {
  levelProblem,
  MAX_MOVES,
  shortest,
} from "../../src/core/types/hanoi-sim.ts";

const level = (start: string, goal: string) =>
  ({ data: { start, goal } }) as unknown as Level;

describe("hanoi verify", () => {
  it.each([
    [e01, 4],
    [m01, 7],
    [m02, 9],
    [h01, 19],
  ] as const)("accepts the shortest way of %o", (l, fewest) => {
    const way = solution(l.data);
    expect(way?.moves).toHaveLength(fewest);
    expect(verify(l as unknown as Level, way)).toEqual({ ok: true });
    expect(direct(l.data)).toBe(l.difficulty === "easy");
  });

  it("needs 2^n - 1 moves for a tower of n discs", () => {
    for (const n of [3, 4, 5, 6])
      expect(shortest("0".repeat(n), "2".repeat(n))).toHaveLength(2 ** n - 1);
  });

  it("refuses what is not a move, and an end that is not the goal", () => {
    // The smallest disc on the left peg, the middle one in the middle.
    const l = level("010", "222");
    const reason = (...moves: number[][]) => verify(l, { moves }).reason;
    expect(reason([1, 0])).toBe("not-a-move"); // larger on smaller
    expect(reason([2, 0])).toBe("not-a-move"); // from an empty peg
    expect(reason([0, 0])).toBe("not-a-move"); // to the same peg
    expect(reason([0, 1])).toBe("not-the-goal");
    expect(reason()).toBe("not-the-goal");
    expect(reason([0, 3])).toBe("invalid-submission");
    expect(reason([0, 1, 2])).toBe("invalid-submission");
    const many = Array.from({ length: MAX_MOVES + 1 }, () => [0, 1]);
    expect(reason(...many)).toBe("invalid-submission");
  });

  it("refuses what is not a level", () => {
    const problem = (start: unknown, goal: unknown) =>
      levelProblem({ start, goal });
    expect(problem("000", "222")).toBeNull();
    expect(problem("000", "000")).toBe("solved");
    expect(problem("000", "2222")).toBe("other-discs");
    expect(problem("00", "22")).toBe("bad-pegs");
    expect(problem("0000000", "2222222")).toBe("bad-pegs");
    expect(problem("003", "222")).toBe("bad-pegs");
    expect(problem(["0", "0", "0"], "222")).toBe("bad-pegs");
    expect(schema.safeParse({ ...e01.data, more: 1 }).success).toBe(false);
    expect(solution({ start: "000", goal: "000" })).toBeNull();
    expect(direct({ start: "000", goal: "000" })).toBe(false);
  });
});
