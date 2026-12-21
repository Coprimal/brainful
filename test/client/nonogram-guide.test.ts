import { describe, expect, it } from "vitest";
import { checkText } from "../../src/client/help/script.ts";
import {
  BANDS,
  boardsOf,
  CROSS_NOTE,
  crossesOf,
  dataOf,
  givenOf,
  RULE_TEXT,
  redsOf,
  STRIPS,
  type Strip,
  TAPS,
  TEXT,
  tilesOf,
} from "../../src/client/types/nonogram/guide-data.ts";
import {
  CROSS,
  lineStates,
  submissionOf,
} from "../../src/client/types/nonogram/logic.ts";
import { check } from "../../src/core/types/nonogram-sim.ts";

const strip = (rule: string) => STRIPS.find((s) => s.rule === rule) as Strip;

/** The marks right after the strip's wrong try (the tap it takes back). */
function wrongTry(s: Strip) {
  const wrong = tilesOf(s).filter((t) => t.until !== undefined);
  expect(wrong).toHaveLength(1);
  const at = wrong[0]?.from ?? 0;
  return { at, marks: boardsOf(s)[at] ?? [] };
}

describe("nonogram guide data", () => {
  it("ends every board satisfying its row and column numbers", () => {
    for (const s of STRIPS) {
      const last = boardsOf(s).at(-1) ?? givenOf(s);
      const d = dataOf(s);
      expect(check(d, submissionOf(d, last).grid)).toEqual({ ok: true });
      expect(lineStates(d, last).every((st) => st === "done")).toBe(true);
    }
  });

  it("shows the runs rule alone: the wrong try makes one run too long", () => {
    const s = strip("runs");
    const { at, marks } = wrongTry(s);
    const states = lineStates(dataOf(s), marks);
    expect(states[0]).toBe("wrong");
    expect(redsOf(s)).toEqual([{ k: 0, at }]);
  });

  it("shows the both rule alone: the wrong try keeps every row, breaks a column", () => {
    const s = strip("both");
    const { at, marks } = wrongTry(s);
    const states = lineStates(dataOf(s), marks);
    // No row is broken; only the tried cell's column shows red.
    const [x] = s.taps[at] ?? [0, 0];
    expect(states[0]).toBe("done");
    expect(states.slice(0, s.h).includes("wrong")).toBe(false);
    expect(states.slice(s.h).filter((st) => st === "wrong")).toHaveLength(1);
    expect(redsOf(s)).toEqual([{ k: s.h + x, at }]);
  });

  it("takes each wrong try back with the very next tap (red for one tap)", () => {
    for (const s of STRIPS) {
      for (const t of tilesOf(s))
        if (t.until !== undefined) expect(t.until).toBe(t.from + 1);
      // Reduced motion shows every tap landed: the last tap stays filled.
      expect(tilesOf(s).at(-1)?.until).toBeUndefined();
      expect(redsOf(s).every((r) => r.at < s.taps.length - 1)).toBe(true);
    }
  });

  it("takes a wrong try back as the game's cycle does: tapped again, crossed", () => {
    for (const s of STRIPS) {
      const back = tilesOf(s).filter((t) => t.until !== undefined);
      expect(crossesOf(s)).toEqual(
        back.map((t) => ({ i: t.i, from: t.until })),
      );
      for (const t of back)
        expect(boardsOf(s)[t.until ?? 0]?.[t.i]).toBe(CROSS);
    }
  });

  it("taps each board under its band, with one target per tap", () => {
    expect(new Set(TAPS).size).toBe(TAPS.length);
    expect(TAPS).toHaveLength(STRIPS.reduce((n, s) => n + s.taps.length, 0));
    let at = 0;
    STRIPS.forEach((s, k) => {
      expect(BANDS[k]).toEqual({ from: at, to: at + s.taps.length - 1 });
      at += s.taps.length;
    });
  });

  it("covers each rule once, says how to play, and words every rule", () => {
    expect(new Set(STRIPS.map((s) => s.rule)).size).toBe(3);
    expect(checkText(TEXT)).toEqual([]);
    for (const l of ["en", "vi"] as const)
      for (const s of STRIPS) expect(RULE_TEXT[l][s.rule]).not.toBe("");
  });

  it("explains the cross in both languages", () => {
    for (const l of ["en", "vi"] as const) expect(CROSS_NOTE[l]).toContain("✕");
  });
});
