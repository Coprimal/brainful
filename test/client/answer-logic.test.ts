import { describe, expect, it } from "vitest";
import e01 from "../../levels/answer/a-e01.json";
import h01 from "../../levels/answer/a-h01.json";
import m01 from "../../levels/answer/a-m01.json";
import { checkText } from "../../src/client/help/script.ts";
import {
  DEMO,
  KEYS,
  RULES,
  TAPS,
  TEXT,
} from "../../src/client/types/answer/guide-data.ts";
import {
  layoutOf,
  nextHint,
  shapesOf,
  type,
} from "../../src/client/types/answer/logic.ts";
import { isAnswer } from "../../src/core/types/answer-sim.ts";
import { unique } from "../../src/core/types/answer-solve.ts";

const LEVELS = [e01, m01, h01].map((l) => [l.id, l.data] as const);

describe("answer: hints", () => {
  it.each(LEVELS)("%s: end with the right number from any state", (_id, d) => {
    const shapes = shapesOf(d);
    for (const start of ["", "9", d.answer[0], `${d.answer}7`, d.answer]) {
      let [shown, digits] = [0, start ?? ""];
      let n = 0;
      do {
        const hint = nextHint(d, shapes, shown, digits);
        if ("shape" in hint) shown++;
        else digits = hint.digits;
      } while (++n < 20 && !(shown === shapes.length && isAnswer(d, digits)));
      expect(isAnswer(d, digits)).toBe(true);
      expect(n).toBeLessThanOrEqual(shapes.length + d.answer.length);
    }
  });
});

describe("answer: typing", () => {
  it("takes six digits at most, and no 0 first", () => {
    expect(type("", 0)).toBe("");
    expect(type("1", 0)).toBe("10");
    expect(type("123456", 7)).toBe("123456");
  });

  it("keeps the equals signs in one column", () => {
    for (const [, d] of LEVELS) {
      const l = layoutOf(d.lines);
      const at = l.rows.map((r) => r.find((i) => i.token === "=")?.x ?? 0);
      for (const x of at) expect(x).toBeCloseTo(at[0] ?? 0);
    }
  });
});

describe("answer: guide", () => {
  it("types the one number that its lines give", () => {
    expect(unique(DEMO)).toBe("unique");
    const typed = TAPS.slice(0, -1).reduce((s, k) => type(s, Number(k)), "");
    expect(isAnswer(DEMO, typed)).toBe(true);
    for (const text of [TEXT, ...RULES.map((r) => r.text)])
      expect(checkText(text)).toEqual([]);
    for (const row of KEYS) expect(checkText(row.text)).toEqual([]);
  });
});
