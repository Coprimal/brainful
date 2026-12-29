import { describe, expect, it } from "vitest";
import { checkText } from "../../src/client/help/script.ts";
import {
  BANDS,
  boardsOf,
  ROWS,
  type Row,
  RULE_TEXT,
  spansOf,
  TAPS,
  TEXT,
} from "../../src/client/types/lights/guide-data.ts";
import { lit, reach } from "../../src/core/types/lights-sim.ts";

const row = (rule: string) => ROWS.find((r) => r.rule === rule) as Row;

describe("lights guide data", () => {
  it("ends every row's taps at its goal", () => {
    for (const r of ROWS) {
      expect(boardsOf(r).at(-1)).toEqual(lit(r.goal));
    }
  });

  it("flips exactly the plus on the flip row's tap", () => {
    const r = row("flip");
    expect(r.taps).toEqual([[1, 1]]);
    const after = boardsOf(r)[0] ?? [];
    const shown = after.flatMap((on, i) => (on ? [i] : []));
    expect(shown.sort()).toEqual(reach(r.w, r.h, 4).sort());
    expect(shown).toHaveLength(5);
  });

  it("shows the goal only on the match row, which needs more than one tap", () => {
    expect(row("flip").showGoal).toBe(false);
    expect(row("match").showGoal).toBe(true);
    expect(row("match").taps.length).toBeGreaterThan(1);
  });

  it("lights each lantern for one tap or to the end (no longer runs)", () => {
    for (const r of ROWS)
      for (const s of spansOf(r))
        if (s.until !== undefined) expect(s.until).toBe(s.from + 1);
  });

  it("taps each board under its band, with one target per tap", () => {
    expect(new Set(TAPS).size).toBe(TAPS.length);
    expect(TAPS).toHaveLength(ROWS.reduce((n, r) => n + r.taps.length, 0));
    let at = 0;
    ROWS.forEach((r, k) => {
      expect(BANDS[k]).toEqual({ from: at, to: at + r.taps.length - 1 });
      at += r.taps.length;
    });
  });

  it("covers each rule once, says how to play, and words every rule", () => {
    expect(new Set(ROWS.map((r) => r.rule)).size).toBe(2);
    expect(checkText(TEXT)).toEqual([]);
    for (const l of ["en", "vi"] as const)
      for (const r of ROWS) expect(RULE_TEXT[r.rule][l]).not.toBe("");
  });
});
