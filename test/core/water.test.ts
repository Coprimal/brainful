import { describe, expect, it } from "vitest";
import type { Level } from "../../src/core/level.ts";
import {
  direct,
  idle,
  schema,
  seen,
  solution,
  verify,
  type WaterData,
} from "../../src/core/types/water.ts";

// Rooms written here only, never a real level's.

/** Down to the gem, on to the valve, up with the water and back to the flag. */
const RISE: WaterData = {
  ground: ["3120", "0000"],
  items: [".SF.", "2G.."],
  water: 0,
};

const level = (data: unknown) => ({ data }) as unknown as Level;
const play = (data: unknown, moves: string) => verify(level(data), { moves });

describe("water", () => {
  it("accepts its own solution, which needs the valve", () => {
    expect(schema.safeParse(RISE).success).toBe(true);
    expect(solution(RISE)).toEqual({ moves: "DLTRUR" });
    expect(play(RISE, "DLTRUR")).toEqual({ ok: true });
    expect([direct(RISE), idle(RISE), seen(RISE)]).toEqual([
      true,
      false,
      "home",
    ]);
  });

  it("refuses a step up and a valve that does nothing", () => {
    expect(play(RISE, "R").reason).toBe("illegal-move");
    expect(play(RISE, "T").reason).toBe("illegal-move");
    expect(play(RISE, "DLTT").reason).toBe("illegal-move");
  });

  it("wants every gem", () => {
    const more = { ...RISE, items: [".SFG", "2G.."] };
    expect(play(more, "DLTRUR").reason).toBe("not-solved");
  });

  it("keeps a gem and a valve under water, and gives them back when dry", () => {
    // Over the gem and the second valve on water 1; the last valve lets it out.
    const deep = {
      ground: ["1001", "3330"],
      items: ["SG10", "...F"],
      water: 1,
    };
    expect(play(deep, "RRT").reason).toBe("illegal-move");
    expect(play(deep, "RRRTD").reason).toBe("not-solved");
    expect(play(deep, "RRRTLLRRD").reason).toBe("illegal-move");
    const back = { ...deep, ground: ["1001", "3331"], items: ["SG10", "...F"] };
    expect(play(back, "RRRTLLRTRD")).toEqual({ ok: true });
  });

  it("keeps the flag under water", () => {
    const row = { ground: ["1101"], items: ["S0GF"], water: 1 };
    expect(schema.safeParse(row).success).toBe(true);
    const low = { ground: ["2100"], items: ["SG1F"], water: 0 };
    expect(play(low, "RRR")).toEqual({ ok: true });
    expect(play(low, "RRTR").reason).toBe("not-solved");
  });

  it("refuses a level that starts under water or has no valve", () => {
    expect(schema.safeParse({ ...RISE, water: 2 }).success).toBe(false);
    const none = { ...RISE, items: [".SF.", ".G.."] };
    expect(schema.safeParse(none).success).toBe(false);
  });
});
