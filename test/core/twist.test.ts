import { describe, expect, it } from "vitest";
import e01 from "../../levels/twist/tw-e01.json";
import e02 from "../../levels/twist/tw-e02.json";
import h01 from "../../levels/twist/tw-h01.json";
import m01 from "../../levels/twist/tw-m01.json";
import m02 from "../../levels/twist/tw-m02.json";
import type { Level } from "../../src/core/level.ts";
import {
  direct,
  schema,
  solution,
  verify,
} from "../../src/core/types/twist.ts";
import { after as turned } from "../../src/core/types/twist-sim.ts";

const level = (rows: string[], goal: string[]) =>
  ({ data: { rows, goal } }) as unknown as Level;

describe("twist verify", () => {
  it.each([
    [e01, 1],
    [e02, 1],
    [m01, 2],
    [m02, 2],
    [h01, 5],
  ] as const)("accepts the shortest way of %o", (l, fewest) => {
    const way = solution(l.data);
    expect(way?.moves).toHaveLength(fewest);
    expect(verify(level(l.data.rows, l.data.goal), way)).toEqual({ ok: true });
    expect(direct(l.data)).toBe(l.difficulty === "easy");
  });

  it("turns the four cells of a block, both ways round", () => {
    expect(turned(3, "abcabcabc", "00+")).toBe("aacbbcabc");
    expect(turned(3, "abcabcabc", "11-")).toBe("abcaccabb");
    const s = "abbabaabbaaaaabb";
    let t = s;
    for (let k = 0; k < 4; k++) {
      t = turned(4, t, "12+");
      expect(t === s).toBe(k === 3);
    }
    expect(turned(4, turned(4, s, "21+"), "21-")).toBe(s);
  });

  it("refuses what is not a turn, and an end that is not the goal", () => {
    const l = level(e01.data.rows, e01.data.goal);
    const reason = (...moves: unknown[]) => verify(l, { moves }).reason;
    expect(reason("10+")).toBeUndefined();
    expect(reason()).toBe("not-the-goal");
    expect(reason("10-")).toBe("not-the-goal");
    expect(reason("20+", "10+")).toBe("not-a-move"); // a block of 4x4 only
    expect(reason("33+")).toBe("invalid-submission");
    expect(reason("00")).toBe("invalid-submission");
    expect(reason(0)).toBe("invalid-submission");
  });

  it("refuses pictures of other colors", () => {
    const read = (goal: string[]) =>
      schema.safeParse({ rows: e01.data.rows, goal }).success;
    expect(read(e01.data.goal)).toBe(true);
    expect(read(["aaa", "abb", "bbb"])).toBe(false);
    expect(read(e01.data.rows)).toBe(false);
  });
});
