import { describe, expect, it } from "vitest";
import e01 from "../../levels/knight/j-e01.json";
import h01 from "../../levels/knight/j-h01.json";
import m01 from "../../levels/knight/j-m01.json";
import type { Level } from "../../src/core/level.ts";
import {
  direct,
  schema,
  solution,
  verify,
} from "../../src/core/types/knight.ts";
import { boardOf, levelProblem } from "../../src/core/types/knight-sim.ts";
import { finish } from "../../src/core/types/knight-solve.ts";

const levelOf = (data: unknown) => ({ data }) as unknown as Level;
/** Eight squares round a hole: one way round, either way. */
const RING = { rows: ["S..", ".#.", "..."] };
const TOUR = [
  [0, 0],
  [2, 1],
  [0, 2],
  [1, 0],
  [2, 2],
  [0, 1],
  [2, 0],
  [1, 2],
];
const reason = (walk: unknown) => verify(levelOf(RING), { walk }).reason;

describe("knight rules", () => {
  it("accepts the solution of every level", () => {
    for (const { data } of [e01, m01, h01])
      expect(verify(levelOf(data), solution(data)).ok).toBe(true);
  });

  it("refuses a wrong start, a wrong step, a square twice or left out", () => {
    expect(reason(TOUR)).toBeUndefined();
    expect(reason([...TOUR].reverse())).toBe("wrong-start");
    expect(reason([])).toBe("wrong-start");
    // Next to it, and the hole two along and one down is no square
    expect(reason([TOUR[0], [1, 0], ...TOUR.slice(2)])).toBe(
      "not-a-knight-move",
    );
    expect(reason([...TOUR.slice(0, 2), TOUR[0]])).toBe("square-twice");
    expect(reason([...TOUR, TOUR[0]])).toBe("square-twice");
    expect(reason(TOUR.slice(0, 7))).toBe("squares-left");
    // Past the edge: not the first square of the next row
    expect(reason([TOUR[0], [5, 0]])).toBe("no-square");
    expect(reason([TOUR[0], [9, 0]])).toBe("invalid-submission");
  });

  it("knows a board without a tour from one it could not settle", () => {
    const four = boardOf({ rows: ["S...", "....", "....", "...."] });
    expect(finish(four, [0])).toBeNull();
    expect(solution({ rows: ["S...", "....", "....", "...."] })).toBeNull();
    const five = boardOf(h01.data);
    expect(finish(five, [five.start], 5)).toBe("unknown");
  });

  it("refuses a level that is no clean board", () => {
    expect(levelProblem(RING)).toBeNull();
    for (const data of [
      null,
      { rows: [] },
      { rows: ["S......"] },
      { rows: Array(7).fill("S..") },
      { rows: ["S..", ".."] },
      { rows: ["...", "..."] },
      { rows: ["S..", "..S"] },
      { rows: ["S..", ".x."] },
      { rows: ["S##", "###"] },
      { rows: ["S..", 3] },
      { ...RING, start: 0 },
    ])
      expect(schema.safeParse(data).success).toBe(false);
  });

  it("calls a level direct when no play of it can go wrong", () => {
    expect(direct(RING)).toBe(true);
    expect(direct(e01.data)).toBe(true);
    expect(direct(m01.data)).toBe(false);
    expect(direct(h01.data)).toBe(false);
  });
});
