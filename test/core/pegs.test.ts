import { describe, expect, it } from "vitest";
import e01 from "../../levels/pegs/pg-e01.json";
import e02 from "../../levels/pegs/pg-e02.json";
import h01 from "../../levels/pegs/pg-h01.json";
import m01 from "../../levels/pegs/pg-m01.json";
import m02 from "../../levels/pegs/pg-m02.json";
import type { Level } from "../../src/core/level.ts";
import { direct, schema, solution, verify } from "../../src/core/types/pegs.ts";
import { boardOf, levelProblem } from "../../src/core/types/pegs-sim.ts";
import { finish } from "../../src/core/types/pegs-solve.ts";

const level = (...rows: string[]) => ({ data: { rows } }) as unknown as Level;

describe("pegs verify", () => {
  it.each([e01, e02, m01, m02, h01])("accepts the solution of $id", (l) => {
    expect(verify(level(...l.data.rows), solution(l.data))).toEqual({
      ok: true,
    });
    expect(direct(l.data)).toBe(l.difficulty === "easy");
  });

  it("refuses what is not a jump, and an end with two pegs", () => {
    const l = level("oo..", "o.o#", "....");
    const reason = (...moves: number[][]) => verify(l, { moves }).reason;
    expect(reason()).toBe("pegs-left");
    expect(reason([0, 2])).toBe("pegs-left");
    expect(reason([1, 3])).toBe("not-a-jump"); // over a hole
    expect(reason([4, 6])).toBe("not-a-jump"); // onto a peg
    expect(reason([0, 5])).toBe("not-a-jump"); // slanted
    expect(reason([6, 4])).toBe("not-a-jump");
    expect(reason([2, 0])).toBe("not-a-jump"); // from a hole
    expect(reason([1, 7])).toBe("not-a-jump"); // where there is no board
    expect(reason([0, 48])).toBe("not-a-jump"); // off the board
    expect(reason([0, 49])).toBe("invalid-submission");
    // Around the edge: the cells follow each other, the holes do not.
    const edge = level("..oo", "....", "o...");
    expect(verify(edge, { moves: [[2, 4]] }).reason).toBe("not-a-jump");
  });

  it("refuses maps that are not a level", () => {
    const problem = (...rows: string[]) => levelProblem({ rows });
    expect(problem("ooo", "...", "...")).toBeNull();
    expect(problem("oo.", "...", "...")).toBe("pegs");
    expect(problem("ooo", "...")).toBe("size");
    expect(problem("ooo", "..", "...")).toBe("not-rectangular");
    expect(problem("oox", "...", "...")).toBe("bad-character");
    expect(schema.safeParse({ rows: e01.data.rows, more: 1 }).success).toBe(
      false,
    );
  });
});

describe("pegs search", () => {
  it("tells a lost board from one it gave up on", () => {
    const lost = boardOf({ rows: ["o.o", "...", "o.o"] });
    expect(finish(lost, lost.pegs)).toBeNull();
    expect(solution({ rows: ["o.o", "...", "o.o"] })).toBeNull();
    expect(direct({ rows: ["o.o", "...", "o.o"] })).toBe(false);
  });
});
