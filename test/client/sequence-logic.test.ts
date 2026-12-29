import { describe, expect, it } from "vitest";
import e01 from "../../levels/sequence/sq-e01.json";
import h01 from "../../levels/sequence/sq-h01.json";
import m01 from "../../levels/sequence/sq-m01.json";
import { checkText } from "../../src/client/help/script.ts";
import {
  DEMO,
  FRAMES,
  RULES,
  TEXT,
} from "../../src/client/types/sequence/guide-data.ts";
import {
  clueOf,
  nextHint,
  nextOpen,
  put,
  reviewTyped,
  rightOf,
  startOf,
  submissionOf,
  type Typed,
  type,
} from "../../src/client/types/sequence/logic.ts";
import { ruleText } from "../../src/client/types/sequence/words.ts";
import { check, type SequenceData } from "../../src/core/types/sequence-sim.ts";
import { fits, KINDS, type Kind } from "../../src/core/types/sequence-solve.ts";
import { T } from "./t.ts";

const LEVELS = [e01, m01, h01].map((l) => ({
  id: l.id,
  d: l.data as SequenceData,
}));

describe("sequence hints", () => {
  it.each(LEVELS)(
    "end $id right, from nothing and from wrong numbers",
    ({ d }) => {
      const wrong = d.rows.map((row) => String(row.next + 1));
      for (const from of [startOf(d), wrong, [...wrong.slice(1), ""]]) {
        let typed: Typed = from;
        let at = d.rows.length - 1;
        const told: number[] = [];
        for (let n = 0; n < 20; n++) {
          const hint = nextHint(d, typed, at, told);
          if (!hint) break;
          at = hint.at;
          // Every row has something to show.
          expect(clueOf(d.rows[at] as never)).not.toBeNull();
          if (hint.kind === "tell") told.push(at);
          else typed = put(typed, at, hint.digits);
        }
        expect(check(d, submissionOf(typed)?.numbers ?? [])).toEqual({
          ok: true,
        });
      }
    },
  );
});

describe("sequence round", () => {
  it("types up to three digits and no zero in front", () => {
    expect(["1", "12", "123", "0", ""].map((t) => type(t, 4))).toEqual([
      "14",
      "124",
      "123",
      "4",
      "4",
    ]);
  });

  it("starts a new number over a wrong one, also with three digits", () => {
    expect(type(type(type("253", 2, true), 4), 3)).toBe("243");
    expect(type("151", 1, true)).toBe("1");
  });

  it("finds the next empty box, counts the right ones, reads a review", () => {
    const { d } = LEVELS[0] as { d: SequenceData };
    const right = d.rows.map((row) => String(row.next));
    const [a = "", b = "", c = ""] = right;
    expect(nextOpen(["", b, ""], 1)).toBe(2);
    expect(nextOpen([a, "", c], 2)).toBe(1);
    expect(nextOpen(right, 0)).toBeNull();
    expect(submissionOf([a, "", c])).toBeNull();
    expect(rightOf(d, [a, "", `${c}0`])).toBe(1);
    expect(reviewTyped(d, { numbers: right.map(Number) })).toEqual(right);
    expect(reviewTyped(d, { numbers: [1, 2, 3] })).toEqual(startOf(d));
  });
});

describe("sequence words", () => {
  it("name every rule in both languages", () => {
    const rows: Record<Kind, number[][]> = {
      add: [
        [4, 7, 10, 13, 16],
        [50, 45, 40, 35, 30],
      ],
      times: [
        [1, 2, 4, 8, 16],
        [96, 48, 24, 12, 6],
      ],
      grow: [
        [1, 3, 6, 10, 15],
        [40, 31, 23, 16, 10],
        [5, 8, 9, 8, 5],
        [9, 6, 5, 6, 9],
      ],
      turns: [
        [2, 7, 5, 10, 8],
        [5, 5, 8, 8, 11],
      ],
      sum: [[1, 4, 5, 9, 14]],
      timesAdd: [
        [2, 7, 22, 67, 202],
        [4, 7, 13, 25, 49],
      ],
      stepsTimes: [
        [50, 53, 59, 71, 95],
        [2, 34, 50, 58, 62],
      ],
      timesTurns: [
        [3, 6, 10, 20, 24, 48],
        [1, 5, 10, 14, 28, 32],
      ],
      mixed: [
        [3, 20, 5, 17, 7, 14, 9],
        [4, 9, 4, 11, 4, 13, 4],
      ],
      turns3: [[2, 3, 6, 8, 9, 12, 14]],
    };
    const texts = KINDS.flatMap((kind) =>
      rows[kind].map((shown) => {
        const [rule] = fits(shown);
        expect(rule?.kind).toBe(kind);
        return (["en", "vi"] as const).map((l) => rule && ruleText(rule, T[l]));
      }),
    );
    expect(texts.flat().every((t) => t && /^\S.+\.$/.test(t))).toBe(true);
    expect(texts.slice(4, 8)).toEqual([
      [
        "Each step adds 1 more than the one before.",
        "Mỗi bước cộng nhiều hơn bước trước 1.",
      ],
      [
        "Each step takes away 1 less than the one before.",
        "Mỗi bước trừ ít hơn bước trước 1.",
      ],
      [
        "Each step is 2 less than the one before.",
        "Mỗi bước kém bước trước 2.",
      ],
      [
        "Each step is 2 more than the one before.",
        "Mỗi bước hơn bước trước 2.",
      ],
    ]);
  });
});

describe("sequence guide data", () => {
  it("plays a round with one wrong number to its end", () => {
    for (const row of DEMO.rows)
      expect(new Set(fits(row.shown).map((f) => f.next))).toEqual(
        new Set([row.next]),
      );
    expect(FRAMES.flatMap((f) => f.right ?? [])).toContain(1);
    const last = FRAMES.at(-1);
    expect(last?.solved).toBe(true);
    expect(last?.typed).toEqual(["18", "16"]);
  });

  it("has short text", () => {
    for (const text of [TEXT, ...Object.values(RULES)])
      expect(checkText(text)).toEqual([]);
  });
});
