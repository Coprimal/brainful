import { describe, expect, it } from "vitest";
import e01 from "../../levels/pyramid/h-e01.json";
import h01 from "../../levels/pyramid/h-h01.json";
import m01 from "../../levels/pyramid/h-m01.json";
import type { Level } from "../../src/core/level.ts";
import {
  direct,
  schema,
  solution,
  verify,
} from "../../src/core/types/pyramid.ts";
import { blocksOf, totalOf } from "../../src/core/types/pyramid-sim.ts";
import { complete } from "../../src/core/types/pyramid-solve.ts";

const levelOf = (data: unknown) => ({ data }) as unknown as Level;
const DATA = {
  blocks: ["+2", "+3", "x4", "-1", "+5", "+9"],
  targets: [14, 13],
};
const reason = (rows: unknown) => verify(levelOf(DATA), { rows }).reason;

describe("pyramid rules", () => {
  it("accepts the solution of every level", () => {
    for (const { data } of [e01, m01, h01])
      expect(verify(levelOf(data), solution(data)).ok).toBe(true);
  });

  it("multiplies before it adds", () => {
    const b = blocksOf(DATA);
    expect(totalOf(b, [0, 1, 2])).toBe(14); // +2 +3 x4, not 20
    expect(totalOf(b, [0, 2, 1])).toBe(11);
    expect(totalOf(b, [1, 3, 2])).toBe(-1); // +3 -1 x4
    // A free place is passed over; without a first block there is no value
    expect(totalOf(b, [1, null, 2])).toBe(12);
    expect(totalOf(b, [null, 0, 1])).toBeNull();
  });

  it("refuses a block twice, a wrong start and a wrong value", () => {
    const row = [0, 1, 2];
    expect(reason([row, [4, 5, 3]])).toBeUndefined();
    expect(reason([[4, 5, 3], row])).toBe("wrong-value");
    expect(reason([row, [4, 5, 2]])).toBe("block-twice");
    expect(reason([row, [3, 4, 5]])).toBe("first-block");
    expect(
      reason([
        [2, 0, 1],
        [4, 5, 3],
      ]),
    ).toBe("first-block");
    expect(reason([row])).toBe("row-count");
    expect(reason([row, [4, 5]])).toBe("row-size");
    expect(reason([row, [4, 5, 9]])).toBe("no-block");
    expect(reason([row, [4, 5, null]])).toBe("invalid-submission");
  });

  it("completes rows around the blocks that lie there", () => {
    const free = [null, null, null];
    expect(complete(DATA, [free, [null, 3, null]])?.[1]?.[1]).toBe(3);
    // The first row then lacks the +2 or the x4
    expect(complete(DATA, [free, [0, null, null]])).toBeNull();
    expect(solution({ ...DATA, targets: [99] })).toBeNull();
  });

  it("refuses a level that is no clean pyramid", () => {
    for (const bad of [
      { blocks: DATA.blocks.slice(1) },
      { blocks: [...DATA.blocks.slice(1), "+0"] },
      { blocks: [...DATA.blocks.slice(1), "/2"] },
      { blocks: [...DATA.blocks.slice(1), 2] },
      { targets: [] },
      { targets: [0] },
      { targets: [100] },
      { targets: [1.5] },
      { targets: [1, 2, 3] },
      { more: 1 },
    ])
      expect(schema.safeParse({ ...DATA, ...bad }).success).toBe(false);
  });

  it("calls a level direct only when it is one target by adding", () => {
    expect([e01, m01, h01].map((l) => direct(l.data))).toEqual([
      true,
      false,
      false,
    ]);
    expect(direct({ ...DATA, targets: [38] })).toBe(false);
    expect(direct(null)).toBe(false);
  });
});
