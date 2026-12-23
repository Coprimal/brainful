import { describe, expect, it } from "vitest";
import type { Level } from "../../src/core/level.ts";
import { schema, solution, verify } from "../../src/core/types/roll.ts";
import { type Dir, FIRST, turn } from "../../src/core/types/roll-sim.ts";
import { direct } from "../../src/core/types/roll-solve.ts";

// Maps written here only, never a real level's.

const makeLevel = (rows: string[]) => ({ data: { rows } }) as unknown as Level;
const rolled = (moves: string) =>
  [...moves].reduce((die, c) => turn(die, c as Dir), FIRST);

describe("roll: the die", () => {
  it("brings up the side it rolls away from", () => {
    expect(rolled("U").top).toBe(5);
    expect(rolled("D").top).toBe(2);
    expect(rolled("L").top).toBe(3);
    expect(rolled("R").top).toBe(4);
  });

  it("is itself again after a roll there and back, not after a round", () => {
    for (const pair of ["UD", "DU", "LR", "RL"])
      expect(rolled(pair)).toEqual(FIRST);
    expect(rolled("RDLU")).not.toEqual(FIRST);
    expect(rolled("RDLU".repeat(3))).toEqual(FIRST);
  });
});

describe("roll verify", () => {
  const rows = ["S...", ".#..", "3..4"];
  const level = makeLevel(rows);

  it("accepts the solution, which meets every mark", () => {
    const sub = solution(level.data);
    expect(sub).not.toBeNull();
    expect(verify(level, sub)).toEqual({ ok: true });
  });

  it("refuses a roll off the floor and a mark left", () => {
    const bad = { ok: false, reason: "bad-move" };
    expect(verify(level, { moves: "U" })).toEqual(bad);
    expect(verify(level, { moves: "RD" })).toEqual(bad);
    const left = { ok: false, reason: "mark-left" };
    expect(verify(level, { moves: "" })).toEqual(left);
    // Onto the first mark with 6 on top, which is not its number.
    expect(verify(level, { moves: "DD" })).toEqual(left);
  });

  it("keeps a mark met after the die rolls on", () => {
    expect(verify(makeLevel(["S4.", "..."]), { moves: "RR" })).toEqual({
      ok: true,
    });
  });

  it("has no solution when a mark is out of reach", () => {
    expect(solution({ rows: ["S#4", ".#."] })).toBeNull();
    expect(solution({ rows: ["S#4", "..#"] })).toBeNull();
  });
});

describe("roll schema", () => {
  it("refuses maps that are no level", () => {
    const bad = [
      ["S..", ".."],
      ["...", "..4"],
      ["S.S", "..4"],
      ["S..", "..."],
      ["S..", "..7"],
      ["S12", "34."],
      ["S......4", "........"],
    ];
    expect(schema.safeParse({ rows: ["S..", "..4"] }).success).toBe(true);
    for (const rows of bad)
      expect(schema.safeParse({ rows }).success, rows.join("/")).toBe(false);
  });
});

describe("roll direct", () => {
  it("is a roll or two to each mark", () => {
    expect(direct({ rows: ["S..", ".4."] })).toBe(true);
    expect(direct({ rows: ["S4", "2."] })).toBe(true);
    // Three rolls, six rolls (the two short ways bring up 4 and 2), and three
    // marks.
    expect(direct({ rows: ["S..", "..6"] })).toBe(false);
    expect(direct({ rows: ["S..", ".6."] })).toBe(false);
    expect(direct({ rows: ["S46", ".3."] })).toBe(false);
  });
});
