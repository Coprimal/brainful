import { describe, expect, it } from "vitest";
import e02 from "../../levels/flags/fg-e02.json";
import h01 from "../../levels/flags/fg-h01.json";
import m01 from "../../levels/flags/fg-m01.json";
import { checkText } from "../../src/client/help/script.ts";
import {
  countriesOf,
  KEYS,
  LESSONS,
  RULES,
  TAPS,
} from "../../src/client/types/flags/guide-data.ts";
import {
  answered,
  moveTo,
  nextHint,
  picksOf,
  questionOf,
  type Round,
  shuffled,
  startOf,
  undone,
} from "../../src/client/types/flags/logic.ts";
import { NAMES } from "../../src/client/types/flags/names.ts";
import type { Level } from "../../src/core/level.ts";
import { verify } from "../../src/core/types/flags.ts";
import { COUNTRIES } from "../../src/core/types/flags-countries.ts";
import {
  answersOf,
  type FlagsData,
  hasLookAlikes,
} from "../../src/core/types/flags-sim.ts";

const LEVELS = [e02, m01, h01] as unknown as Level[];
const dataOf = (level: Level) => level.data as FlagsData;

/** Plays on with hints alone, as the board does, to the end of the round. */
function hintOn(d: FlagsData, from: Round): Round {
  let r = from;
  for (let q = questionOf(d, r); q; q = questionOf(d, r)) {
    const first = nextHint(q, []);
    if (!("strike" in first)) throw new Error("the first hint picks");
    // What is left: the right answer and one other
    const left = answersOf(q).filter((code) => !first.strike.includes(code));
    expect(left).toHaveLength(2);
    expect(left).toContain(q.ask);
    const second = nextHint(q, first.strike);
    if (!("pick" in second)) throw new Error("the second hint picks nothing");
    r = answered(r, second.pick === q.ask);
  }
  return r;
}

describe("flags board", () => {
  it("brings a country picked wrong back at the end, until it is right", () => {
    const d = dataOf(m01 as unknown as Level);
    let r = answered(startOf(d), false);
    expect(r.queue.at(-1)).toBe(0);
    expect(questionOf(d, r)).toBe(d.questions[1]);
    for (let i = 1; i < d.questions.length; i++) r = answered(r, true);
    // Every other one is done, this one is asked again, as often as it takes
    expect(verify(m01 as unknown as Level, { picks: picksOf(d, r) }).ok).toBe(
      false,
    );
    r = answered(r, false);
    expect(questionOf(d, r)).toBe(d.questions[0]);
    r = answered(r, true);
    expect(questionOf(d, r)).toBeUndefined();
    expect(verify(m01 as unknown as Level, { picks: picksOf(d, r) })).toEqual({
      ok: true,
    });
  });

  it("ends in picks verify accepts by hints alone, also after a wrong one", () => {
    for (const level of LEVELS) {
      const d = dataOf(level);
      for (const from of [startOf(d), answered(startOf(d), false)]) {
        const picks = picksOf(d, hintOn(d, from));
        expect(verify(level, { picks })).toEqual({ ok: true });
      }
    }
  });

  it("goes back to the last country picked right", () => {
    const d = dataOf(e02 as unknown as Level);
    const start = startOf(d);
    expect(undone(answered(start, false))).toBeNull();
    // Right, then wrong: back to the first one
    const r = undone(answered(answered(start, true), false));
    expect(r?.queue).toEqual([0, 2, 3, 4, 5, 6, 7, 1]);
    expect(r?.done).toEqual([]);
  });

  it("shuffles without losing an answer", () => {
    expect(shuffled([1, 2, 3, 4], () => 0)).toEqual([2, 3, 4, 1]);
    expect(shuffled([1, 2, 3, 4], () => 0.999)).toEqual([1, 2, 3, 4]);
  });

  it("moves among the answers and stops at the rim", () => {
    expect(moveTo(0, "ArrowDown", 4, 2)).toBe(2);
    expect(moveTo(3, "ArrowUp", 4, 2)).toBe(1);
    expect(moveTo(2, "ArrowDown", 4, 2)).toBe(2);
    expect(moveTo(0, "ArrowRight", 4, 2)).toBe(1);
    expect(moveTo(1, "ArrowRight", 4, 2)).toBe(1);
    expect(moveTo(2, "ArrowLeft", 4, 2)).toBe(2);
    expect(moveTo(1, "ArrowDown", 4, 1)).toBe(2);
    expect(moveTo(0, "x", 4, 2)).toBeNull();
  });

  it("names every country, no two alike", () => {
    expect([...NAMES.keys()].sort()).toEqual([...COUNTRIES.keys()].sort());
    for (const locale of ["en", "vi"] as const) {
      const names = [...NAMES.values()].map((name) => name[locale]);
      expect(names.every((name) => name.trim() !== "")).toBe(true);
      expect(new Set(names).size).toBe(names.length);
    }
  });
});

describe("flags guide", () => {
  it("plays each way: one country wrong, and right when it comes back", () => {
    for (const lesson of LESSONS) {
      const { stages } = lesson;
      expect(stages).toHaveLength(TAPS.length);
      let queue = countriesOf(lesson);
      stages.forEach(({ ask, answers, tap }, i) => {
        expect(ask).toBe(queue[0]);
        expect(new Set(answers).size).toBe(4);
        expect(answers).toContain(ask);
        expect(answers).toContain(tap);
        expect(hasLookAlikes(answers)).toBe(false);
        expect(tap === ask).toBe(i > 0);
        queue = tap === ask ? queue.slice(1) : [...queue.slice(1), ask];
      });
      expect(queue).toEqual([]);
    }
  });

  it("keeps its texts short", () => {
    for (const { text } of [...LESSONS, ...RULES])
      expect(checkText(text)).toEqual([]);
    for (const { text } of KEYS) expect(checkText(text)).toEqual([]);
  });
});
