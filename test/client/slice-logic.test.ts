import { describe, expect, it } from "vitest";
import easy from "../../levels/slice/sl-e01.json" with { type: "json" };
import hard from "../../levels/slice/sl-h01.json" with { type: "json" };
import medium from "../../levels/slice/sl-m01.json" with { type: "json" };
import { checkText } from "../../src/client/help/script.ts";
import {
  DEMO,
  FRAMES,
  RULES,
  TEXT,
} from "../../src/client/types/slice/guide-data.ts";
import {
  nextHint,
  type Picks,
  picked,
  reviewPicks,
  startOf,
  submissionOf,
  WHOLE,
} from "../../src/client/types/slice/logic.ts";
import {
  answersOf,
  check,
  levelProblem,
  optionsOf,
  type SliceData,
} from "../../src/core/types/slice-sim.ts";
import { APART, nearest } from "../../src/core/types/slice-solve.ts";

const LEVELS = [easy, medium, hard].map(
  (l) => [l.id, l.data as unknown as SliceData] as const,
);

describe("slice hints", () => {
  it.each(LEVELS)("%s: end in picks verify accepts", (_id, d) => {
    const wrong = answersOf(d).map((n) => (n + 1) % 4);
    for (const from of [startOf(d), wrong]) {
      let picks: Picks = from;
      let stages = d.rows.map(() => WHOLE);
      let presses = 0;
      for (
        let hint = nextHint(d, picks, 1, stages);
        hint;
        hint = nextHint(d, picks, 1, stages)
      ) {
        const { at } = hint;
        if (hint.kind === "pick") picks = picked(picks, at, hint.n);
        else {
          const { stage } = hint;
          stages = stages.map((s, i) => (i === at ? stage : s));
        }
        expect(++presses).toBeLessThanOrEqual(3 * d.rows.length);
      }
      expect(presses).toBe(3 * d.rows.length);
      const round = submissionOf(picks);
      expect(check(d, round?.picks ?? [])).toEqual({ ok: true });
      expect(reviewPicks(d, round)).toEqual(picks);
    }
  });
});

describe("slice guide data", () => {
  it("asks one fair question", () => {
    // A round has more questions; the others differ in where the plane lies.
    const rows = [0, 0.2, 0.4].map((d) => ({
      ...DEMO,
      cut: { ...DEMO.cut, d },
    }));
    expect(levelProblem({ rows })).toBeNull();
    expect(nearest({ rows: [DEMO] })).toBeGreaterThanOrEqual(APART);
  });

  it("is a play that ends solved, only at its end, with one wrong pick", () => {
    const right = FRAMES.map((f) => f.pick === DEMO.at);
    expect(FRAMES.findIndex((f) => f.solved)).toBe(FRAMES.length - 1);
    expect(right.at(-1)).toBe(true);
    const wrong = FRAMES.filter((f) => f.isWrong);
    expect(wrong).toHaveLength(1);
    expect(wrong[0]?.pick).not.toBe(DEMO.at);
    for (const f of FRAMES) expect(f.hand).toBeLessThan(optionsOf(DEMO).length);
  });

  it("says it in a few short words", () => {
    for (const text of [TEXT, ...Object.values(RULES)])
      expect(checkText(text)).toEqual([]);
  });
});
