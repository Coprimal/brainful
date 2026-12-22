import { describe, expect, it } from "vitest";
import e01 from "../../levels/sums/u-e01.json";
import h01 from "../../levels/sums/u-h01.json";
import m01 from "../../levels/sums/u-m01.json";
import { checkText } from "../../src/client/help/script.ts";
import {
  DEMO,
  FOUND,
  KEYS,
  RULES,
  TARGET,
  TEXT,
} from "../../src/client/types/sums/guide-data.ts";
import {
  addFind,
  type Finds,
  nextHint,
  reviewFinds,
  stepsIn,
} from "../../src/client/types/sums/logic.ts";
import type { Level } from "../../src/core/level.ts";
import { solution, verify } from "../../src/core/types/sums.ts";
import { check, findsOf, sumOf } from "../../src/core/types/sums-sim.ts";

const LEVELS = [e01, m01, h01];

describe("sums board", () => {
  it("hints lead to a set verify accepts, from any point", () => {
    for (const { data } of LEVELS) {
      for (const start of [[], findsOf(data).slice(-2)]) {
        let finds: Finds = start;
        for (let r = nextHint(data, finds); r; r = nextHint(data, finds))
          finds = addFind(finds, r);
        const level = { data } as unknown as Level;
        expect(verify(level, { rects: finds }).ok).toBe(true);
      }
    }
  });

  it("hints the smallest first", () => {
    const [a, b] = [nextHint(e01.data, []), nextHint(h01.data, [])];
    expect(a).toEqual({ x: 1, y: 0, w: 2, h: 1 });
    expect(b && b.w * b.h).toBe(4);
  });

  it("does not count a rectangle found before again", () => {
    const [r] = findsOf(e01.data);
    if (!r) throw new Error("no find");
    const once = addFind([], r);
    expect(addFind(once, { ...r })).toBe(once);
  });

  it("keeps the outlines apart, and off the digits", () => {
    const row = (x: number, w: number) => ({ x, y: 0, w, h: 1 });
    expect(stepsIn([row(0, 2), row(1, 2), row(4, 1)])).toEqual([0, 1, 0]);
    for (const { data } of LEVELS)
      for (const order of [findsOf(data), [...findsOf(data)].reverse()])
        expect(Math.max(...stepsIn(order))).toBeLessThanOrEqual(2);
  });

  it("reviews the finds in the order they were found", () => {
    const rects = [...findsOf(m01.data)].reverse();
    expect(reviewFinds(m01.data, { rects })).toEqual(rects);
  });

  it("reviews an accepted set only", () => {
    expect(reviewFinds(m01.data, solution(m01.data))).toHaveLength(4);
    expect(reviewFinds(m01.data, { rects: [] })).toEqual([]);
    expect(reviewFinds(m01.data, null)).toEqual([]);
  });
});

describe("sums guide", () => {
  it("ends the demo solved, by the game's rules", () => {
    const rects = FOUND.map((f) => f.r);
    expect(check(DEMO, rects)).toEqual({ ok: true });
    expect(FOUND.map((f) => f.after)).toEqual([1, 3, 4]);
  });

  it("shows strips that are right, but for the wrong one", () => {
    for (const { strip } of RULES) {
      const d = { rows: [...strip.rows], target: DEMO.target };
      for (const r of strip.rects)
        expect(sumOf(d, r) === d.target).toBe(!strip.wrong);
    }
  });

  it("keeps every text short", () => {
    for (const text of [
      TEXT,
      TARGET,
      ...RULES.map((r) => r.text),
      ...KEYS.map((k) => k.text),
    ])
      expect(checkText(text)).toEqual([]);
  });
});
