import { describe, expect, it } from "vitest";
import e01 from "../../levels/gates/gt-e01.json";
import h01 from "../../levels/gates/gt-h01.json";
import m01 from "../../levels/gates/gt-m01.json";
import type { Level } from "../../src/core/level.ts";
import {
  direct,
  idle,
  schema,
  solution,
  verify,
} from "../../src/core/types/gates.ts";
import { levelProblem } from "../../src/core/types/maze-sim.ts";

// The clock, gates and hourglasses; walls, keys and doors are in maze.test.ts.
// Maps written here only, but for the samples of `direct`.

const makeLevel = (data: unknown) => ({ data }) as unknown as Level;

describe("gates", () => {
  // The gate `1` shuts after step 7 and is 8 steps away; the hourglass `2` is
  // 7 steps away and sets the clock back to 3.
  const GLASS = {
    rows: ["###.#.", "...S##", "..##..", ".#E...", "..1.#.", "2#...#"],
    clock: [{ until: 7 }, { set: 3 }],
  };

  it("judges a step onto a gate by the number of that step", () => {
    // The gate is two steps from the start; the way below goes around it.
    const enter = (gate: object) =>
      verify(makeLevel({ rows: ["S.1E", "...."], clock: [gate] }), {
        moves: "RRR",
      });
    const shut = { ok: false, reason: "gate-shut" };
    expect(enter({ until: 2 })).toEqual({ ok: true });
    expect(enter({ until: 1 })).toEqual(shut);
    expect(enter({ from: 2 })).toEqual({ ok: true });
    expect(enter({ from: 3 })).toEqual(shut);
  });

  it("opens the gate again with the hourglass", () => {
    const level = makeLevel(GLASS);
    expect(verify(level, { moves: "LLDLDDRRU" })).toEqual({
      ok: false,
      reason: "gate-shut",
    });
    expect(solution(GLASS)).toEqual({ moves: "LLDLDDDURRU" });
    expect(verify(level, solution(GLASS))).toEqual({ ok: true });
  });

  it("is idle when no hourglass is needed", () => {
    expect(idle(GLASS)).toBe(false);
    expect(idle({ ...GLASS, clock: [{ until: 8 }, { set: 3 }] })).toBe(true);
  });

  it("is direct only when it is short and never shuts anyone in", () => {
    expect(solution(e01.data)?.moves).toHaveLength(12);
    expect(direct(e01.data)).toBe(true);
    for (const { data } of [m01, h01]) expect(direct(data)).toBe(false);
    // Two steps to the side, and the gate is shut for good.
    const once = { rows: ["..S1E"], clock: [{ until: 2 }] };
    expect(solution(once)).toEqual({ moves: "RR" });
    expect(direct(once)).toBe(false);
    // An hourglass there opens it again.
    const again = { rows: ["2.S1E"], clock: [{ until: 2 }, { set: 0 }] };
    expect(direct(again)).toBe(false);
    expect(direct({ ...again, clock: [{ until: 3 }, { set: 0 }] })).toBe(true);
  });

  it("names each problem of the clock", () => {
    const cases: [string, unknown, string][] = [
      ["S1E", undefined, "digit-without-entry"],
      ["S12E", [{ until: 9 }], "digit-without-entry"],
      ["S1E", [{ until: 9 }, { set: 0 }], "entry-without-cell"],
      ["S.E", [], "clock"],
      ["S1E", [{ until: 9 }, ...new Array(9).fill({ set: 1 })], "clock"],
      ["S1E", { 0: { until: 9 } }, "clock"],
      ["S1E", new Array(1), "clock-entry"],
      ["S1E", [null], "clock-entry"],
      ["S1E", [{}], "clock-entry"],
      ["S1E", [{ until: 9, from: 1 }], "clock-entry"],
      ["S1E", [{ until: 0 }], "clock-entry"],
      ["S1E", [{ until: 41 }], "clock-entry"],
      ["S1E", [{ until: 1.5 }], "clock-entry"],
      ["S1E", [{ until: "9" }], "clock-entry"],
      ["S1E", [{ from: 2 }], "unreachable"],
    ];
    for (const [row, clock, problem] of cases) {
      const data = { rows: [row], clock };
      expect(levelProblem(data), JSON.stringify(data)).toBe(problem);
      expect(schema.safeParse(data).success).toBe(false);
    }
  });
});
