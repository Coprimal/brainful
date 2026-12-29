import { describe, expect, it } from "vitest";
import medium from "../../levels/cards/z-m01.json";
import { checkText } from "../../src/client/help/script.ts";
import {
  DEMO,
  KEYS,
  ROW,
  RULES,
  TEXT,
} from "../../src/client/types/cards/guide-data.ts";
import {
  brokenRules,
  type CardsData,
  cross,
  type Marks,
  mark,
  nextHint,
  pickOf,
  startOf,
  submissionOf,
  tap,
} from "../../src/client/types/cards/logic.ts";
import { sentence } from "../../src/client/types/cards/words.ts";
import {
  type Card,
  COLORS,
  holds,
  levelProblem,
  type Rule,
  SHAPES,
} from "../../src/core/types/cards-sim.ts";
import { unique } from "../../src/core/types/cards-solve.ts";
import { T } from "./t.ts";

const D = medium.data as CardsData;
const tapped = (d: CardsData, ...numbers: number[]) =>
  numbers.reduce<Marks>((marks, n) => {
    const next = tap(marks, n);
    if (next === "full") throw new Error("full");
    return next;
  }, startOf(d));

describe("cards board", () => {
  it("picks, crosses out, clears, and never takes a fifth card", () => {
    expect(tapped(D, 3)[2]).toBe("pick");
    expect(tapped(D, 3, 3)[2]).toBe("out");
    expect(tapped(D, 3, 3, 3)[2]).toBe("");
    expect(tap(tapped(D, 1, 2, 3, 4), 5)).toBe("full");
    expect(cross(cross(tapped(D, 3), 3), 3)[2]).toBe("");
  });

  it("judges the rules only with four cards", () => {
    expect(brokenRules(D, tapped(D, 1, 2, 3))).toEqual([]);
    expect(brokenRules(D, tapped(D, 1, 2, 3, 4))).not.toEqual([]);
    expect(submissionOf(D, tapped(D, 8, 5, 4, 2))).toEqual({
      pick: [2, 4, 5, 8],
    });
  });

  it("hints lead to the answer from any board", () => {
    const boards = [
      startOf(D),
      tapped(D, 1, 3),
      tapped(D, 1, 3, 6, 7),
      cross(cross(startOf(D), 2), 8),
    ];
    for (let marks of boards) {
      for (let i = 0; i < 12 && !submissionOf(D, marks); i++) {
        const hint = nextHint(D, marks);
        if (!hint) break;
        marks = hint.marks;
      }
      expect(submissionOf(D, marks)).not.toBeNull();
      expect(nextHint(D, marks)).toBeNull();
    }
    expect(nextHint(D, mark(startOf(D), 2, "out"))?.kind).toBe("clear");
  });
});

describe("cards rules in words", () => {
  it("has a sentence of its own for every rule, in en and vi", () => {
    const looks = [...COLORS, ...SHAPES] as const;
    const rules: Rule[] = [
      { kind: "sum", n: 20 },
      { kind: "span", n: 5 },
      ...[1, 2, 3, 4].flatMap((i): Rule[] =>
        [...looks, 7].map((is) => ({ kind: "at", i, is })),
      ),
      ...[0, 1, 2, 3, 4].flatMap((n): Rule[] =>
        [...looks, "even" as const].map((of) => ({ kind: "count", of, n })),
      ),
    ];
    for (const locale of ["en", "vi"] as const) {
      const said = rules.map((rule) => sentence(rule, T[locale]));
      expect(new Set(said).size).toBe(rules.length);
      expect(said.join(" ")).not.toMatch(/undefined| {2}|null/);
    }
  });
});

describe("cards guide", () => {
  it("plays a level to its only answer", () => {
    expect(levelProblem(DEMO.d)).toBeNull();
    expect(unique(DEMO.d)).toBe("unique");
    const end = tapped(DEMO.d, ...DEMO.taps);
    expect(submissionOf(DEMO.d, end)).toEqual({ pick: pickOf(end) });
    // The places fill from the first to the fourth
    expect(pickOf(end)).toEqual(DEMO.taps);
  });

  it("shows rules that are true of the strip, in the board's words", () => {
    // Only the numbers and looks of the row matter, not the cards between
    const cards: Card[] = Array.from({ length: 12 }, () => ({
      c: "r",
      s: "t",
    }));
    for (const { n, card } of ROW) cards[n - 1] = card;
    const kinds = new Set<string>();
    for (const { text, strip } of RULES) {
      if (strip.kind !== "row" || !strip.rule) continue;
      kinds.add(strip.rule.kind);
      const pick = ROW.map(({ n }) => n);
      expect(holds(cards, strip.rule, pick)).toBe(true);
      expect(text.en.startsWith(sentence(strip.rule, T.en))).toBe(true);
      expect(text.vi.startsWith(sentence(strip.rule, T.vi))).toBe(true);
    }
    expect([...kinds].sort()).toEqual(["at", "count", "span", "sum"]);
  });

  it("keeps its texts short", () => {
    for (const text of [TEXT, ...RULES.map((r) => r.text)])
      expect(checkText(text)).toEqual([]);
    for (const { text } of KEYS) expect(checkText(text)).toEqual([]);
  });
});
