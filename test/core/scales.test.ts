import { describe, expect, it } from "vitest";
import type { Level } from "../../src/core/level.ts";
import {
  direct,
  schema,
  solution,
  verify,
} from "../../src/core/types/scales.ts";
import { levelProblem } from "../../src/core/types/scales-sim.ts";
import { complete } from "../../src/core/types/scales-solve.ts";

const level = (data: unknown) => ({ data }) as unknown as Level;
const TWO = {
  scales: [
    { left: [9], right: [2] },
    { left: [2], right: [6] },
  ],
  pool: [5, 3, 2, 1],
};
const L = (scale: number) => ({ scale, pan: "L" as const });
const R = (scale: number) => ({ scale, pan: "R" as const });
const PLACE = [R(0), L(1), R(0), L(1)];

describe("scales verify", () => {
  it("accepts level scales and the computed solution", () => {
    expect(verify(level(TWO), { place: PLACE })).toEqual({ ok: true });
    expect(verify(level(TWO), solution(TWO)).ok).toBe(true);
  });

  it("refuses a weight left out, an uneven scale and a scale that is not there", () => {
    const reason = (place: unknown) => verify(level(TWO), { place });
    expect(reason(PLACE.slice(1))).toMatchObject({ reason: "weight-count" });
    expect(reason([L(0), ...PLACE.slice(1)])).toMatchObject({
      reason: "not-level",
    });
    expect(reason([R(2), ...PLACE.slice(1)])).toMatchObject({
      reason: "no-such-scale",
    });
    expect(reason([null, ...PLACE.slice(1)])).toMatchObject({
      reason: "invalid-submission",
    });
  });
});

describe("scales levels", () => {
  it("refuses data that is no level", () => {
    const one = { left: [1], right: [] };
    for (const [data, problem] of [
      [null, "not-an-object"],
      [{ scales: [], pool: [1] }, "scale-count"],
      [{ scales: [one, one, one, one], pool: [4] }, "scale-count"],
      [{ scales: [{ left: [], right: [] }], pool: [1, 1] }, "empty-scale"],
      [{ scales: [{ left: [21], right: [] }], pool: [1] }, "bad-pan"],
      [{ scales: [{ left: [1.5], right: [] }], pool: [1] }, "bad-pan"],
      [{ scales: [one], pool: [] }, "bad-pool"],
      [{ scales: [one], pool: [2] }, "odd-total"],
    ] as const) {
      expect(levelProblem(data)).toBe(problem);
      expect(schema.safeParse(data).success).toBe(false);
      expect(solution(data)).toBeNull();
      expect(direct(data)).toBe(false);
    }
  });
});

describe("scales complete", () => {
  it("fills the rest, says when that can't be done or the steps run out", () => {
    expect(complete(TWO, [null, L(1), null, null])).toEqual(PLACE);
    expect(complete(TWO, [L(0), null, null, null])).toBe("none");
    expect(complete(TWO, [], { left: 1 })).toBe("unknown");
    const never = { scales: [{ left: [9], right: [1] }], pool: [1, 1] };
    expect(solution(never)).toBeNull();
  });
});

describe("scales direct", () => {
  it("takes one scale where the lighter pan always gets the next weight", () => {
    const one = (left: number[], right: number[], pool: number[]) =>
      direct({ scales: [{ left, right }], pool });
    expect(one([6], [3], [5, 3, 1])).toBe(true);
    // 5 + 4 = 3 + 3 + 3: the heaviest two belong together
    expect(one([1], [1], [5, 4, 3, 3, 3])).toBe(false);
    expect(one([3], [3], [5, 4, 3])).toBe(false);
    expect(direct(TWO)).toBe(false);
  });
});
