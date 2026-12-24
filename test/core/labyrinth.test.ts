import { describe, expect, it } from "vitest";
import e01 from "../../levels/labyrinth/lb-e01.json";
import h01 from "../../levels/labyrinth/lb-h01.json";
import m01 from "../../levels/labyrinth/lb-m01.json";
import type { Level } from "../../src/core/level.ts";
import {
  direct,
  schema,
  solution,
  verify,
} from "../../src/core/types/labyrinth.ts";
import { boardOf, levelProblem } from "../../src/core/types/labyrinth-sim.ts";
import { wrongWays } from "../../src/core/types/labyrinth-solve.ts";

const level = (data: unknown) => ({ data }) as unknown as Level;

/** Down the first column, up in the middle, down the last column. */
const SMALL = {
  rows: ["1020", "1210", "2230", "0000"],
  in: "T0",
  out: "B3",
};

describe("labyrinth verify", () => {
  it.each([e01, m01, h01])("accepts the solution of $id", (l) => {
    const way = solution(l.data);
    expect(verify(level(l.data), way)).toEqual({ ok: true });
    expect(verify(level(l.data), { moves: way?.moves.slice(0, -1) }).ok).toBe(
      false,
    );
  });

  it("refuses walls on all four sides, the gaps, a detour and an early end", () => {
    expect(solution(SMALL)).toEqual({ moves: "DDRRULURRDDD" });
    const reason = (moves: string) => verify(level(SMALL), { moves }).reason;
    expect(reason("DDRRULURRDDD")).toBeUndefined();
    // Right and left through a wall, then down and up through one
    expect(reason("R")).toBe("wall");
    expect(reason("DDRRULL")).toBe("wall");
    expect(reason("DDD")).toBe("wall");
    expect(reason("DDRRUU")).toBe("wall");
    // Out of the entrance and of the exit
    expect(reason("U")).toBe("wall");
    expect(reason("DDRRULURRDDDD")).toBe("wall");
    expect(reason("DUDDRRULURRDDD")).toBe("cell-twice");
    expect(reason("DDRRULURRDD")).toBe("not-at-the-exit");
    expect(reason("X")).toBe("invalid-submission");
  });
});

describe("labyrinth levels", () => {
  it("climb by how deep the wrong ways go", () => {
    const all = [e01, m01, h01].map((l) => l.data);
    expect(all.map(direct)).toEqual([true, false, false]);
    expect(all.map((d) => solution(d)?.moves.length)).toEqual([20, 30, 74]);
    const deep = all.map((d) => {
      const b = boardOf(d);
      return b ? wrongWays(b).filter((n) => n > 3) : [];
    });
    expect(deep).toEqual([[], [9, 8], [4, 28, 21, 25, 38]]);
  });

  it("have exactly one way: no loop, no closed room, nor both", () => {
    const bad = (rows: string[]) => levelProblem({ ...SMALL, rows });
    expect(bad(SMALL.rows)).toBeNull();
    // One wall fewer, one more, and one moved: then the passages are as many
    // as they should be.
    expect(bad(["0020", "1210", "2230", "0000"])).toBe("loop");
    expect(bad(["1020", "1210", "2230", "0100"])).toBe("closed-room");
    expect(bad(["0020", "1210", "2230", "0100"])).toBe("closed-room");
    expect(bad(["1021", "1210", "2230", "0000"])).toBe("wall-on-the-frame");
    expect(bad(["1020", "1210", "2230", "0002"])).toBe("wall-on-the-frame");
    expect(schema.safeParse(SMALL).success).toBe(true);
    expect(schema.safeParse({ ...SMALL, keys: [] }).success).toBe(false);
  });

  it("refuse gaps off the board or at the same cell", () => {
    for (const gaps of [
      { in: "T4" },
      { in: "X0" },
      { in: "T00" },
      { out: "T0" },
      { out: "L0" },
    ])
      expect(levelProblem({ ...SMALL, ...gaps })).not.toBeNull();
    expect(levelProblem({ ...SMALL, out: "R3" })).toBeNull();
  });
});
