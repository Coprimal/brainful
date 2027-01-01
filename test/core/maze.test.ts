import { describe, expect, it } from "vitest";
import e01 from "../../levels/maze/m-e01.json";
import h01 from "../../levels/maze/m-h01.json";
import m01 from "../../levels/maze/m-m01.json";
import { canonical } from "../../src/core/canonical.ts";
import type { Level } from "../../src/core/level.ts";
import { direct, schema, solution, verify } from "../../src/core/types/maze.ts";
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

describe("maze direct", () => {
  it("holds for the easy level, not for the medium and the hard one", () => {
    expect([e01, m01, h01].map(({ data }) => direct(data))).toEqual([
      true,
      false,
      false,
    ]);
  });

  it("takes a wrong way of three steps, not one of four", () => {
    expect(direct({ rows: ["S..E", ".###", ".###", ".###"] })).toBe(true);
    expect(direct({ rows: ["S..E", ".###", ".###", ".###", ".###"] })).toBe(
      false,
    );
    // Cells no one can get to are no way at all.
    expect(direct({ rows: ["SE#....."] })).toBe(true);
  });

  it("takes no key and no door, however small the map", () => {
    expect(direct({ rows: ["SaE"] })).toBe(false);
    expect(direct({ rows: ["SaAE"] })).toBe(false);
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

  it("schema rejects a clock: those levels are Timed Gates", () => {
    const data = { rows: ["S1E"], clock: [{ until: 9 }] };
    expect(levelProblem(data)).toBeUndefined();
    expect(schema.safeParse(data).success).toBe(false);
  });
});

// Stored boards, hashes and solutions hang on these: they never change.
describe("the sample mazes", () => {
  it.each([
    [e01, "RRDRRDD"],
    [m01, "RDDLDDDDRRUUDDLLUUUURRRRUURRLLDDRRRRDDDD"],
    [
      h01,
      "RDDRRRUUDDLDDRRRUUUURRDDRRUURRRLLLDDDDRRUUDDLLUULLUULLDDDDLLLDLLDDRRDDRLUULLUURURRRRUUUURRDDRRDDRRDDDLDDLLUULLLDD",
    ],
  ])("keep the solution and the stored text of $id", ({ data }, moves) => {
    expect(solution(data)).toEqual({ moves });
    expect(canonical(schema.parse(data))).toBe(canonical(data));
  });
});
