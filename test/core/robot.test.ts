import { describe, expect, it } from "vitest";
import type { Level } from "../../src/core/level.ts";
import {
  direct,
  schema,
  solution,
  verify,
} from "../../src/core/types/robot.ts";
import { type Program, run } from "../../src/core/types/robot-sim.ts";

// A corner: two cells east, then two north; stars at the corner and the end.
const CORNER = {
  rows: ["..B", "..g", "brR"],
  start: { x: 0, y: 2, dir: "e" as const },
  slots: [5, 2],
  solution: [
    ["F", "F", "L", "2", ""],
    ["F", "F"],
  ],
};
const level = (data: unknown) => ({ data }) as unknown as Level;
const outcome = (program: Program) => run(CORNER, program).outcome;
const tried = (program: unknown) => verify(level(CORNER), { program });

describe("robot verify", () => {
  it("accepts the stored program and any other that takes every star", () => {
    expect(verify(level(CORNER), solution(CORNER))).toEqual({ ok: true });
    // Row 1 runs itself: forward, and a turn on red.
    const other = {
      ...CORNER,
      rows: ["..B", "..b", "bbR"],
    };
    const program = [
      ["F", "rL", "1", "", ""],
      ["", ""],
    ];
    expect(verify(level(other), { program })).toEqual({ ok: true });
  });

  it("refuses a program that leaves the floor, stops early or never ends", () => {
    const row2 = ["", ""];
    expect(tried([["F", "F", "F", "", ""], row2])).toMatchObject({
      reason: "crashed",
    });
    expect(tried([["F", "F", "", "", ""], row2])).toMatchObject({
      reason: "stopped",
    });
    expect(tried([["L", "1", "", "", ""], row2])).toMatchObject({
      reason: "endless",
    });
  });

  it("refuses a program that does not fit the level", () => {
    const row2 = ["F", "F"];
    for (const program of [
      [["F", "F", "L", "2"], row2],
      [["F", "F", "L", "2", ""]],
      [["F", "F", "L", "3", ""], row2],
      [["F", "F", "L", "2", "r"], row2],
      [["F", "F", "L", "2", "FF"], row2],
      [["F", "F", "L", "2", null], row2],
      "FFL2",
    ])
      expect(tried(program).ok, JSON.stringify(program)).toBe(false);
  });
});

describe("robot run", () => {
  it("counts calls and skipped commands, and passes over empty slots", () => {
    const { steps } = run(CORNER, [
      ["", "gF", "2", "", "F"],
      ["F", ""],
    ]);
    // Skipped, the call, row 2's step, then on behind the call.
    expect(steps.map((s) => [s.row, s.slot, s.skipped, s.x])).toEqual([
      [0, 1, true, 0],
      [0, 2, false, 0],
      [1, 0, false, 1],
      [0, 4, false, 2],
    ]);
  });

  it("ends as soon as the last star is taken", () => {
    const { steps } = run(CORNER, [
      ["F", "F", "L", "2", "F"],
      ["F", "F"],
    ]);
    expect(steps).toHaveLength(6);
  });

  it("stops every loop, also one that piles up calls", () => {
    expect(outcome([["1", "", "", "", ""], []])).toBe("endless");
    expect(outcome([["1", "F", "", "", ""], []])).toBe("endless");
    // Rows that call each other, turning on the spot.
    const spin = run(CORNER, [
      ["L", "2", "", "", ""],
      ["1", ""],
    ]);
    expect(spin.outcome).toBe("endless");
    expect(spin.steps.length).toBeLessThan(20);
  });
});

describe("robot levels", () => {
  it("refuses a plan, a start or a solution that cannot be right", () => {
    const refused = (change: object) =>
      !schema.safeParse({ ...CORNER, ...change }).success;
    expect(refused({})).toBe(false);
    for (const change of [
      { rows: ["..B", "..g", "br"] },
      { rows: ["..x", "..g", "brR"] },
      { rows: ["..b", "..g", "brr"] },
      { start: { x: 0, y: 0, dir: "e" } },
      { start: { x: 2, y: 2, dir: "n" } },
      { start: { x: 0, y: 2, dir: "x" } },
      { slots: [5, 9] },
      { slots: [5] },
      {
        solution: [
          ["F", "F", "L", "F", ""],
          ["", ""],
        ],
      },
    ])
      expect(refused(change), JSON.stringify(change)).toBe(true);
  });

  it("knows a plain list of moves", () => {
    expect(direct(CORNER)).toBe(false);
    const plain = { slots: [5], solution: [["F", "F", "L", "F", "F"]] };
    expect(direct({ ...CORNER, ...plain })).toBe(true);
  });
});
