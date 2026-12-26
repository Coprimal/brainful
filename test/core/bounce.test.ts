import { describe, expect, it } from "vitest";
import type { Level } from "../../src/core/level.ts";
import {
  type BounceData,
  direct,
  idle,
  schema,
  seen,
  solution,
  verify,
} from "../../src/core/types/bounce.ts";
import {
  parseYard,
  run,
  type Springs,
  type Yard,
} from "../../src/core/types/bounce-sim.ts";

// Boards written here only, never a real level's.

/** Three leaps to the corner, where a spring sends the ball up. */
const CORNER: BounceData = {
  ground: ["0002", "0000"],
  items: ["...F", "S..."],
  throw: "R",
  springs: 1,
};

const level = (data: unknown) => ({ data }) as unknown as Level;
const play = (data: unknown, springs: unknown) =>
  verify(level(data), { springs });
const yard = (over: Partial<BounceData>) =>
  parseYard({ ...CORNER, ...over }) as Yard;
/** Where the ball lands, how high it can still rise there, and the end. */
const way = (y: Yard, springs: Springs = new Map()) => {
  const { hops, end } = run(y, springs);
  return [hops.map(({ to, rise }) => `${to}:${rise}`).join(" "), end];
};

describe("bounce", () => {
  it("accepts its own solution, which needs the spring", () => {
    expect(schema.safeParse(CORNER).success).toBe(true);
    expect(solution(CORNER)).toEqual({ springs: [[3, 1, "U"]] });
    expect(play(CORNER, [[3, 1, "U"]])).toEqual({ ok: true });
    expect(play(CORNER, []).reason).toBe("not-solved");
    expect([direct(CORNER), idle(CORNER)]).toEqual([true, false]);
    expect(seen(CORNER)).toBe("home");
  });

  it("loses a step with every landing and goes over the edge", () => {
    expect(way(yard({}))).toEqual(["5:2 6:1 7:0", "stop"]);
    expect(
      way(yard({ ground: ["002", "000"], items: ["..F", "S.."] })),
    ).toEqual(["4:2 5:1 -1:0", "off"]);
  });

  it("stops at a floor that is too high, and goes round for ever on springs", () => {
    const wall = yard({ ground: ["0000", "0030"], items: ["...F", "S..."] });
    expect(way(wall)).toEqual(["5:2 5:0", "wall"]);
    const ring = way(yard({ springs: 3 }), new Map([[5, "L"]]));
    expect(ring).toEqual(["5:3 4:3", "loop"]);
  });

  it("gets further from high up", () => {
    const from = (z: number) =>
      way(
        yard({ ground: ["000002", `${z}00000`], items: [".....F", "S....."] }),
      );
    expect(from(0)).toEqual(["7:2 8:1 9:0", "stop"]);
    expect(from(2)).toEqual(["7:4 8:3 9:2 10:1 11:0", "stop"]);
  });

  it("wants every gem before the basket", () => {
    const y = yard({ ground: ["0000", "0000"], items: ["...G", "S.F."] });
    expect(way(y)).toEqual(["5:2 6:0", "short"]);
  });

  it("refuses springs that can't be", () => {
    const why = (springs: unknown) => play(CORNER, springs).reason;
    expect(
      why([
        [3, 1, "U"],
        [2, 1, "R"],
      ]),
    ).toBe("illegal-springs");
    expect(why([[0, 1, "U"]])).toBe("illegal-springs");
    expect(why([[3, 0, "U"]])).toBe("illegal-springs");
    expect(why([[4, 1, "U"]])).toBe("off-the-board");
    expect(why([[3, 1, "X"]])).toBe("invalid-submission");
    const two = { ...CORNER, springs: 2 };
    expect(
      play(two, [
        [3, 1, "U"],
        [3, 1, "R"],
      ]).reason,
    ).toBe("two-in-one-cell");
    expect(idle(two)).toBe(true);
  });

  it("refuses broken levels", () => {
    for (const over of [
      { throw: "L" },
      { throw: "X" },
      { springs: 0 },
      { springs: 5 },
      { items: ["...F", "...."] },
      { ground: ["0004", "0000"] },
    ])
      expect(schema.safeParse({ ...CORNER, ...over }).success).toBe(false);
  });
});
