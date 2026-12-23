import { describe, expect, it } from "vitest";
import e01 from "../../levels/shift/sh-e01.json";
import e02 from "../../levels/shift/sh-e02.json";
import h01 from "../../levels/shift/sh-h01.json";
import m01 from "../../levels/shift/sh-m01.json";
import m02 from "../../levels/shift/sh-m02.json";
import type { Level } from "../../src/core/level.ts";
import { levelProblem } from "../../src/core/picture.ts";
import {
  direct,
  schema,
  solution,
  verify,
} from "../../src/core/types/shift.ts";
import { after as pushed } from "../../src/core/types/shift-sim.ts";

const level = (rows: string[], goal: string[]) =>
  ({ data: { rows, goal } }) as unknown as Level;

describe("shift verify", () => {
  it.each([
    [e01, 1],
    [e02, 2],
    [m01, 2],
    [m02, 3],
    [h01, 5],
  ] as const)("accepts the shortest way of %o", (l, fewest) => {
    const way = solution(l.data);
    expect(way?.moves).toHaveLength(fewest);
    expect(verify(level(l.data.rows, l.data.goal), way)).toEqual({ ok: true });
    expect(direct(l.data)).toBe(l.difficulty === "easy");
  });

  it("pushes a line on by one cell, round the edge", () => {
    expect(pushed(3, "abcaaabbb", "r0+")).toBe("cabaaabbb");
    expect(pushed(3, "abcaaabbb", "r0-")).toBe("bcaaaabbb");
    expect(pushed(3, "abcaaabbb", "c2+")).toBe("abbaacbba");
    expect(pushed(3, "abcaaabbb", "c2-")).toBe("abaaabbbc");
    const s = "abbabaabbaaaaabb";
    let t = s;
    for (let k = 0; k < 4; k++) {
      t = pushed(4, t, "c1+");
      expect(t === s).toBe(k === 3);
    }
  });

  it("refuses what is not a push, and an end that is not the goal", () => {
    const l = level(e01.data.rows, e01.data.goal);
    const reason = (...moves: unknown[]) => verify(l, { moves }).reason;
    expect(reason("r0-")).toBeUndefined();
    expect(reason()).toBe("not-the-goal");
    expect(reason("r0+")).toBe("not-the-goal");
    expect(reason("r3+", "r0-")).toBe("not-a-move"); // a line of 4x4 only
    expect(reason("d0+")).toBe("invalid-submission");
    expect(reason(0)).toBe("invalid-submission");
  });

  it("refuses maps that are not a level", () => {
    const problem = (rows: string[], goal: string[]) =>
      levelProblem({ rows, goal });
    const four = ["aabb", "aabb", "aabb", "aabb"];
    expect(problem(e02.data.rows, e02.data.goal)).toBeNull();
    expect(problem(four, four)).toBe("solved");
    expect(problem(["aab", "aaa", "aaa"], ["bba", "aaa", "aaa"])).toBe(
      "other-colors",
    );
    expect(problem(["aaa", "aaa", "aaa"], ["aaa", "aaa", "aaa"])).toBe(
      "colors",
    );
    expect(
      problem(["aabc", ...four.slice(1)], ["caab", ...four.slice(1)]),
    ).toBe("colors");
    expect(problem(["aab", "aaa", "aaa"], four)).toBe("other-size");
    expect(problem(["ab", "aa"], ["ba", "aa"])).toBe("bad-map");
    expect(problem(["aab", "aaa"], ["aba", "aaa"])).toBe("bad-map");
    expect(problem(["aax", "aaa", "aaa"], ["axa", "aaa", "aaa"])).toBe(
      "bad-map",
    );
    expect(schema.safeParse({ ...e01.data, more: 1 }).success).toBe(false);
  });
});
