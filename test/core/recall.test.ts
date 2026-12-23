import { describe, expect, it } from "vitest";
import easy from "../../levels/recall/rc-e01.json";
import hard from "../../levels/recall/rc-h01.json";
import medium from "../../levels/recall/rc-m01.json";
import type { Level } from "../../src/core/level.ts";
import {
  direct,
  minSeconds,
  schema,
  solution,
  verify,
} from "../../src/core/types/recall.ts";

const LEVELS = [easy, medium, hard] as unknown as Level[];

describe("recall", () => {
  it("accepts its own solution, nothing swapped, missing or added", () => {
    for (const level of LEVELS) {
      const taps = solution(level.data)?.taps ?? [];
      const ok = (t: number[]) => verify(level, { taps: t }).ok;
      expect(ok(taps)).toBe(true);
      expect(ok([taps[0], taps[2], taps[1], ...taps.slice(3)])).toBe(false);
      expect(ok(taps.slice(0, -1))).toBe(false);
      expect(ok([...taps, 0])).toBe(false);
    }
  });

  it("refuses a round of the wrong length, a square twice or off the grid", () => {
    const ok = (last: number[], size = 3) =>
      schema.safeParse({ size, rounds: [[4], [0, 8], last] }).success;
    expect(ok([2, 3, 7])).toBe(true);
    expect(ok([2, 3])).toBe(false);
    expect(ok([2, 3, 7, 8])).toBe(false);
    expect(ok([2, 3, 2])).toBe(false);
    expect(ok([2, 3, 9])).toBe(false);
    expect(ok([2, 3, 9], 4)).toBe(true);
    expect(ok([2, 3, 7], 7)).toBe(false);
  });

  it("calls only small grids with short rounds easy", () => {
    expect(LEVELS.map((l) => direct(l.data))).toEqual([true, false, false]);
  });

  it("asks for time for a perfect play and two more last rounds", () => {
    // 10 squares and 4 rounds, then twice 4 squares and a round
    expect(minSeconds(easy.data)).toBe(Math.ceil(17.4 + 2 * 6.3));
  });
});
