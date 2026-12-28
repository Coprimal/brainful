import { describe, expect, it } from "vitest";
import e01 from "../../levels/matrix/mx-e01.json";
import h01 from "../../levels/matrix/mx-h01.json";
import m01 from "../../levels/matrix/mx-m01.json";
import { checkText } from "../../src/client/help/script.ts";
import {
  DEMO,
  FRAMES,
  RULES,
  TEXT,
} from "../../src/client/types/matrix/guide-data.ts";
import {
  hintRule,
  nextHint,
  nextOpen,
  type Picks,
  picked,
  reviewPicks,
  rightOf,
  startOf,
  submissionOf,
} from "../../src/client/types/matrix/logic.ts";
import { ruleText } from "../../src/client/types/matrix/words.ts";
import { check, type MatrixData } from "../../src/core/types/matrix-sim.ts";
import {
  KINDS,
  type Prop,
  rulesOf,
} from "../../src/core/types/matrix-solve.ts";
import { T } from "./t.ts";

const LEVELS = [e01, m01, h01].map((l) => ({
  id: l.id,
  d: l.data as MatrixData,
}));

describe("matrix hints", () => {
  it.each(LEVELS)(
    "end $id right, from nothing and from wrong picks",
    ({ d }) => {
      const wrong = d.questions.map((q) => (q.answer + 1) % 6);
      for (const from of [startOf(d), wrong, [...wrong.slice(1), null]]) {
        let picks: Picks = from;
        let at = d.questions.length - 1;
        const told: number[] = [];
        for (let n = 0; n < 20; n++) {
          const hint = nextHint(d, picks, at, told);
          if (!hint) break;
          at = hint.at;
          // Every question has a rule to tell.
          expect(hintRule(d.questions[at] as never)).toBeDefined();
          if (hint.kind === "rule") told.push(at);
          else picks = picked(picks, at, hint.n);
        }
        expect(check(d, submissionOf(picks)?.picks ?? [])).toEqual({
          ok: true,
        });
      }
    },
  );
});

describe("matrix round", () => {
  it("counts the right ones and goes on to the next open question", () => {
    const { d } = LEVELS[0] as { d: MatrixData };
    const [a = 0, b = 0, c = 0] = d.questions.map((q) => q.answer);
    expect(rightOf(d, [a, null, (c + 1) % 6])).toBe(1);
    expect(submissionOf([a, null, c])).toBeNull();
    expect(nextOpen([null, b, null], 2)).toBe(0);
    expect(nextOpen([a, b, c], 1)).toBeNull();
    expect(reviewPicks(d, { picks: [a, b, c] })).toEqual([a, b, c]);
    expect(reviewPicks(d, { picks: [a, b, (c + 1) % 6] })).toEqual(startOf(d));
  });
});

describe("matrix words", () => {
  it("name every rule in both languages", () => {
    const props: Prop[] = ["shape", "fill", "size", "count", "turn", "dots"];
    for (const prop of props)
      for (const kind of KINDS)
        for (const by of kind === "step" ? [-2, 1, 4, 6] : [0]) {
          const rule = { prop, kind, by, axis: "rows" } as const;
          expect(ruleText(rule, T.en)).toMatch(/^In each row, .+\.$/);
          expect(ruleText(rule, T.vi)).toMatch(/^Ở mỗi hàng, .+\.$/);
        }
  });
});

describe("matrix guide data", () => {
  it("plays a round with one wrong pick to its end", () => {
    expect(DEMO.questions.map((q) => rulesOf(q).length)).toEqual([2, 1]);
    expect(FRAMES.flatMap((f) => f.right ?? [])).toContain(1);
    const last = FRAMES.at(-1);
    expect(last?.solved).toBe(true);
    expect(rightOf(DEMO, last?.picks ?? [])).toBe(DEMO.questions.length);
  });

  it("has short text", () => {
    for (const text of [TEXT, ...Object.values(RULES)])
      expect(checkText(text)).toEqual([]);
  });
});
