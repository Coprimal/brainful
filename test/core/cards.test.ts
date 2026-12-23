import { describe, expect, it } from "vitest";
import easy from "../../levels/cards/z-e01.json";
import hard from "../../levels/cards/z-h01.json";
import medium from "../../levels/cards/z-m01.json";
import type { Level } from "../../src/core/level.ts";
import {
  direct,
  schema,
  solution,
  unique,
  verify,
} from "../../src/core/types/cards.ts";

const LEVELS = [easy, medium, hard] as unknown as Level[];
const data = (level: Level) => schema.parse(level.data);

describe("cards", () => {
  it("accepts its own solution on every sample level", () => {
    for (const level of LEVELS)
      expect(verify(level, solution(level.data))).toEqual({ ok: true });
  });

  it("refuses three cards, a card twice, falling numbers and a broken rule", () => {
    const [level] = LEVELS;
    const no = (pick: number[]) =>
      expect(verify(level, { pick }).ok).toBe(false);
    no([3, 4, 6]);
    no([3, 4, 4, 8]);
    no([8, 6, 4, 3]);
    no([3, 4, 6, 9]);
    // Card 5 is no circle
    no([3, 4, 5, 8]);
  });

  it("has one answer, and no rule that could be left out", () => {
    for (const level of LEVELS) {
      const d = data(level);
      expect(unique(d)).toBe("unique");
      d.rules.forEach((_, i) => {
        const rules = d.rules.filter((_, j) => j !== i);
        expect(unique({ ...d, rules })).toBe("multiple");
      });
    }
  });

  it("finds the easy level by one rule at a time, not the others", () => {
    expect(LEVELS.map((level) => direct(level.data))).toEqual([
      true,
      false,
      false,
    ]);
  });

  it("refuses data out of bounds", () => {
    const d = data(LEVELS[0]);
    const no = (x: unknown) => expect(schema.safeParse(x).success).toBe(false);
    no({ ...d, cards: d.cards.slice(1) });
    no({ ...d, rules: d.rules.slice(2) });
    no({ ...d, rules: [...d.rules, d.rules[0]] });
    no({ ...d, rules: [...d.rules, { kind: "at", i: 1, is: 9 }] });
    no({ ...d, rules: [...d.rules, { kind: "sum", n: 20, m: 1 }] });
  });
});
