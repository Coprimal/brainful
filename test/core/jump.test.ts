import { describe, expect, it } from "vitest";
import e01 from "../../levels/jump/ju-e01.json";
import e02 from "../../levels/jump/ju-e02.json";
import h01 from "../../levels/jump/ju-h01.json";
import m01 from "../../levels/jump/ju-m01.json";
import m02 from "../../levels/jump/ju-m02.json";
import type { Level } from "../../src/core/level.ts";
import { direct, schema, solution, verify } from "../../src/core/types/jump.ts";

const level = (rows: string[], start: number[] = [0, 0]) =>
  ({ data: { rows, start } }) as unknown as Level;

describe("jump verify", () => {
  it.each([
    [e01, 2],
    [e02, 3],
    [m01, 4],
    [m02, 5],
    [h01, 8],
  ] as const)("accepts the shortest way of %o", (l, fewest) => {
    const way = solution(l.data);
    expect(way?.moves).toHaveLength(fewest);
    expect(verify(level(l.data.rows, l.data.start), way)).toEqual({ ok: true });
    expect(direct(l.data)).toBe(l.difficulty === "easy");
  });

  it("refuses a leap that does not land on a cell", () => {
    // 2 1 *     right: over the 1, onto the goal
    // . 1 1     down: over the gap, onto the 1
    // 1 1 1
    const l = level(["21*", ".11", "111"]);
    const reason = (moves: unknown) => verify(l, { moves }).reason;
    expect(reason("R")).toBeUndefined();
    expect(reason("D")).toBe("not-the-goal");
    expect(reason("DU")).toBe("bad-leap"); // onto the gap
    expect(reason("L")).toBe("bad-leap"); // off the board
    expect(reason("RR")).toBe("bad-leap"); // on from the goal
    expect(reason("")).toBe("not-the-goal");
    expect(reason("X")).toBe("invalid-submission");
    expect(reason("DR".repeat(51))).toBe("invalid-submission");
  });

  it("does not count a goal the piece only flies over", () => {
    const l = level(["2*1", "111", "111"]);
    expect(verify(l, { moves: "R" }).reason).toBe("not-the-goal");
    expect(verify(l, { moves: "RL" })).toEqual({ ok: true });
  });

  it("says when there is no way", () => {
    expect(solution({ rows: ["311", "111", "11*"], start: [0, 0] })).toBeNull();
  });

  it("refuses a map that is no level", () => {
    const read = (rows: string[], start: unknown = [0, 0]) =>
      schema.safeParse({ rows, start }).success;
    expect(read(["11*", "111", "111"])).toBe(true);
    expect(read(["11*", "111", "11*"])).toBe(false);
    expect(read(["111", "111", "111"])).toBe(false);
    expect(read(["11*", "111", "11"])).toBe(false);
    expect(read(["17*", "111", "111"])).toBe(false);
    expect(read(["11*", "111", "111"], [2, 0])).toBe(false); // on the goal
    expect(read(["11*", "111", "111"], [0, 3])).toBe(false);
    expect(read([".1*", "111", "111"])).toBe(false);
  });
});
