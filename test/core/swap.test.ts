import { describe, expect, it } from "vitest";
import e01 from "../../levels/swap/sw-e01.json";
import e02 from "../../levels/swap/sw-e02.json";
import h01 from "../../levels/swap/sw-h01.json";
import m01 from "../../levels/swap/sw-m01.json";
import m02 from "../../levels/swap/sw-m02.json";
import type { Level } from "../../src/core/level.ts";
import { direct, schema, solution, verify } from "../../src/core/types/swap.ts";
import { levelProblem } from "../../src/core/types/swap-sim.ts";

const level = (rows: string[], goal: string[]) =>
  ({ data: { rows, goal } }) as unknown as Level;

describe("swap verify", () => {
  it.each([
    [e01, 3],
    [e02, 6],
    [m01, 8],
    [m02, 9],
    [h01, 11],
  ] as const)("accepts the shortest way of %o", (l, fewest) => {
    const way = solution(l.data);
    expect(way?.moves).toHaveLength(fewest);
    expect(verify(level(l.data.rows, l.data.goal), way)).toEqual({ ok: true });
    expect(direct(l.data)).toBe(l.difficulty === "easy");
  });

  it("refuses what is not a move, and an end that is not the goal", () => {
    const l = level(["ab.", "#.b"], [".ba", "#.b"]);
    const reason = (...moves: number[][]) => verify(l, { moves }).reason;
    expect(reason([0, 2])).toBeUndefined(); // over one piece
    expect(reason()).toBe("not-the-goal");
    expect(reason([1, 2])).toBe("not-the-goal");
    expect(reason([0, 4])).toBe("not-a-move"); // slanted
    expect(reason([0, 1])).toBe("not-a-move"); // onto a piece
    expect(reason([0, 3])).toBe("not-a-move"); // where there is no board
    expect(reason([2, 1])).toBe("not-a-move"); // from an empty cell
    expect(reason([1, 2], [0, 2])).toBe("not-a-move"); // onto a piece, over a gap
    expect(reason([0, 48])).toBe("not-a-move");
    expect(reason([0, 49])).toBe("invalid-submission");
    // Over an empty cell, over two pieces, and round the edge of a row.
    const wide = level(["a..b", "bab#"], ["b..a", "bab#"]);
    const wrong = (m: number[]) => verify(wide, { moves: [m] }).reason;
    expect(wrong([0, 2])).toBe("not-a-move");
    expect(verify(level(["abb."], ["bba."]), { moves: [[0, 3]] }).reason).toBe(
      "not-a-move",
    );
    expect(
      verify(level(["ab.", "bab"], ["ab.", "bba"]), { moves: [[3, 2]] }).reason,
    ).toBe("not-a-move");
  });

  it("refuses maps that are not a level", () => {
    const problem = (rows: string[], goal: string[]) =>
      levelProblem({ rows, goal });
    expect(problem(["a.b"], ["b.a"])).toBeNull();
    expect(problem(["a.b"], ["a.b"])).toBe("solved");
    expect(problem(["a.b"], ["b.b"])).toBe("other-pieces");
    expect(problem(["a.b"], ["b#a"])).toBe("other-outline");
    expect(problem(["a.b"], ["b.", "a#"])).toBe("other-outline");
    expect(problem(["aab"], ["baa"])).toBe("gaps");
    expect(problem(["a.."], ["..a"])).toBe("one-kind");
    expect(problem(["axb"], ["bxa"])).toBe("bad-map");
    expect(problem(["aaaaaaa", "bbbbbb."], ["bbbbbb.", "aaaaaaa"])).toBe(
      "size",
    );
    expect(schema.safeParse({ ...e01.data, more: 1 }).success).toBe(false);
  });

  it("has no way to a goal that can't be reached", () => {
    expect(solution({ rows: ["a#b", "..#"], goal: ["b#a", "..#"] })).toBeNull();
    expect(direct({ rows: ["a#b", "..#"], goal: ["b#a", "..#"] })).toBe(false);
  });
});
