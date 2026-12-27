import { describe, expect, it } from "vitest";
import e01 from "../../levels/maze/m-e01.json";
import h01 from "../../levels/maze/m-h01.json";
import m01 from "../../levels/maze/m-m01.json";
import { canonical } from "../../src/core/canonical.ts";
import type { Level } from "../../src/core/level.ts";
import {
  idle,
  rate,
  schema,
  solution,
  verify,
} from "../../src/core/types/maze.ts";
import { levelProblem, parseMaze } from "../../src/core/types/maze-sim.ts";

// Maps written here only, never a real level's.
//
// A 6 × 4 map: the start top left, the `b` key at the end of the top row,
// its door (`B`) on the way down the left side, the exit bottom right.
// Down first: the door is locked; right to the key, back, then down
// through the door and along the bottom to the exit.
//   S . . . b #
//   . # # # # #
//   B # # # # #
//   . . . . E #
const KEYED = ["S...b#", ".#####", "B#####", "....E#"];
const SOLUTION = "RRRRLLLLDDDRRRR";

const makeLevel = (data: unknown) => ({ data }) as unknown as Level;

const keyed = makeLevel({ rows: KEYED });
const run = (moves: unknown) => verify(keyed, { moves });

describe("maze verify", () => {
  it("accepts a walk that picks the key first, then ends on the exit", () => {
    expect(run(SOLUTION)).toEqual({ ok: true });
  });

  it("accepts a plain walk to the exit", () => {
    const open = makeLevel({ rows: ["S..", "..E"] });
    expect(verify(open, { moves: "RRD" })).toEqual({ ok: true });
  });

  it("rejects a walk through a door whose key is not held", () => {
    expect(run("DD")).toEqual({ ok: false, reason: "door-locked" });
    expect(run("DDDRRRR")).toEqual({ ok: false, reason: "door-locked" });
  });

  it("rejects a walk that does not end on the exit", () => {
    expect(run("")).toEqual({ ok: false, reason: "not-exit" });
    expect(run(`${SOLUTION}L`)).toEqual({ ok: false, reason: "not-exit" });
  });

  it("rejects a wall and the map's edge", () => {
    expect(run("R".repeat(5))).toEqual({ ok: false, reason: "wall" });
    expect(run("U")).toEqual({ ok: false, reason: "off-map" });
  });

  it("rejects malformed submissions", () => {
    for (const bad of ["RX", "r", 7, null, ["R"]]) {
      expect(run(bad)).toEqual({ ok: false, reason: "invalid-submission" });
    }
    expect(verify(keyed, { moves: SOLUTION, extra: 1 })).toEqual({
      ok: false,
      reason: "invalid-submission",
    });
  });

  it("rejects an invalid level, whatever the moves", () => {
    for (const data of [null, { rows: [] }, { rows: ["S#E"] }]) {
      expect(verify(makeLevel(data), { moves: "RR" })).toEqual({
        ok: false,
        reason: "invalid-level",
      });
    }
  });
});

describe("maze levelProblem", () => {
  it("accepts a valid map", () => {
    expect(levelProblem({ rows: KEYED })).toBeUndefined();
    expect(schema.safeParse({ rows: KEYED }).success).toBe(true);
  });

  it("names each problem", () => {
    const cases: [unknown, string][] = [
      [null, "not-an-object"],
      [{ rows: [] }, "size"],
      [{ rows: ["S.E", ".."] }, "not-rectangular"],
      [{ rows: ["S E"] }, "bad-character"],
      [{ rows: ["..E"] }, "starts"],
      [{ rows: ["S.."] }, "exits"],
      [{ rows: ["SaEa"] }, "duplicate-key"],
      [{ rows: ["SAE"] }, "door-without-key"],
      [{ rows: ["S#E"] }, "unreachable"],
      // The key behind its own door.
      [{ rows: ["SAaE"] }, "unreachable"],
    ];
    for (const [data, problem] of cases) {
      expect(levelProblem(data)).toBe(problem);
      expect(parseMaze(data)).toBeNull();
      expect(schema.safeParse(data).success).toBe(false);
    }
  });

  it("schema rejects an unknown key", () => {
    expect(schema.safeParse({ rows: KEYED, extra: 1 }).success).toBe(false);
  });
});

// Stored boards, hashes and solutions hang on these: they never change.
describe("a maze without a clock", () => {
  it.each([
    [e01, "RRDRRDD"],
    [m01, "RDDLDDDDRRUUDDLLUUUURRRRUURRLLDDRRRRDDDD"],
    [
      h01,
      "RDDRRRUUDDLDDRRRUUUURRDDRRUURRRLLLDDDDRRUUDDLLUULLUULLDDDDLLLDLLDDRRDDRLUULLUURURRRRUUUURRDDRRDDRRDDDLDDLLUULLLDD",
    ],
  ])("keeps the solution and the stored text of $id", ({ data }, moves) => {
    expect(solution(data)).toEqual({ moves });
    expect(canonical(schema.parse(data))).toBe(canonical(data));
  });
});

describe("a maze with a clock", () => {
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
    expect(rate(GLASS)).toBe("unrated");
  });

  it("is idle when no hourglass is needed", () => {
    expect(idle(GLASS)).toBe(false);
    expect(idle({ ...GLASS, clock: [{ until: 8 }, { set: 3 }] })).toBe(true);
    expect(idle({ rows: KEYED })).toBe(false);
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
