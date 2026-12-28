import { describe, expect, it } from "vitest";
import { checkText } from "../../src/client/help/script.ts";
import {
  BANDS,
  clashIn,
  RULE_TEXT,
  STRIPS,
  type Strip,
  stepsOf,
  TAPS,
  TEXT,
} from "../../src/client/types/gems/guide-data.ts";
import { DOT, GEM } from "../../src/client/types/gems/logic.ts";
import type { Gem } from "../../src/core/types/gems-sim.ts";

const strip = (rule: string) => STRIPS.find((s) => s.rule === rule) as Strip;

/** The gems on a strip when its taps are done. */
const finalGems = (s: Strip) => stepsOf(s).at(-1)?.gems ?? s.givens;

const cells = (s: Strip): Gem[] =>
  Array.from(
    { length: s.w * s.h },
    (_, i): Gem => [i % s.w, Math.floor(i / s.w)],
  );

const has = (gems: readonly Gem[], [x, y]: Gem) =>
  gems.some(([gx, gy]) => gx === x && gy === y);

/** Whether gem `c` keeps the row, column and touch rules with every gem. */
const keepsLines = (gems: readonly Gem[], [x, y]: Gem) =>
  gems.every(
    ([gx, gy]) =>
      gx !== x && gy !== y && (Math.abs(gx - x) > 1 || Math.abs(gy - y) > 1),
  );

describe("gems guide data", () => {
  it("ends every board with no rule broken", () => {
    for (const s of STRIPS) {
      const gems = finalGems(s);
      for (const a of gems)
        for (const b of gems) if (a !== b) expect(clashIn(s, a, b)).toBe(false);
      expect(stepsOf(s).at(-1)?.bad).toEqual([]);
    }
  });

  it("taps as the game cycles: a dot first, then the gem", () => {
    for (const s of STRIPS) {
      const steps = stepsOf(s);
      steps.forEach((st, j) => {
        const before = steps
          .slice(0, j)
          .filter((p) => p.x === st.x && p.y === st.y);
        if (before.length === 0) expect(st.v).toBe(DOT);
        if (before.length === 1) expect(st.v).toBe(GEM);
      });
      // A cell's taps come together, so a mark shows until its next tap.
      steps.forEach((st, j) => {
        const next = steps[j + 1];
        if (!st.stays)
          expect(next && next.x === st.x && next.y === st.y).toBe(true);
      });
    }
  });

  it("shows the row and column rule alone: no colors, the gem is forced", () => {
    const s = strip("rowcol");
    expect(s.regions).toBeUndefined();
    const gems = finalGems(s);
    for (let i = 0; i < s.w; i++) {
      expect(gems.filter(([x]) => x === i)).toHaveLength(1);
      expect(gems.filter(([, y]) => y === i)).toHaveLength(1);
    }
    // Only one cell lies outside every given gem's row and column.
    const free = cells(s).filter(([x, y]) =>
      s.givens.every(([gx, gy]) => gx !== x && gy !== y),
    );
    expect(free).toEqual([s.taps.at(-1)]);
  });

  it("shows the color rule alone: the colors decide the gem", () => {
    const s = strip("region");
    expect(s.regions).toBeDefined();
    const target = s.taps.at(-1) as Gem;
    const open = cells(s).filter((c) => keepsLines(s.givens, c));
    expect(open.length).toBeGreaterThan(1);
    expect(
      open.filter((c) => s.givens.every((g) => !clashIn(s, g, c))),
    ).toEqual([target]);
    const letters = new Set(s.regions?.join(""));
    expect(new Set(finalGems(s).map(([x, y]) => s.regions?.[y]?.[x]))).toEqual(
      letters,
    );
  });

  it("shows the touch rule alone: the wrong gem only touches, in red", () => {
    const s = strip("touch");
    expect(s.regions).toBeUndefined();
    const wrong = stepsOf(s).filter((st) => st.bad.length > 0);
    expect(wrong).toHaveLength(1);
    const w = wrong[0];
    expect(w?.v).toBe(GEM);
    expect(w?.stays).toBe(false);
    const [g] = s.givens;
    expect(g && w).toBeTruthy();
    if (!g || !w) return;
    expect(w.x !== g[0] && w.y !== g[1]).toBe(true);
    expect(Math.abs(w.x - g[0]) <= 1 && Math.abs(w.y - g[1]) <= 1).toBe(true);
    expect(has(finalGems(s), [w.x, w.y])).toBe(false);
  });

  it("shows a dot that stays and a gem on the taps board", () => {
    const steps = stepsOf(strip("taps"));
    expect(steps.some((st) => st.stays && st.v === DOT)).toBe(true);
    expect(steps.some((st) => st.stays && st.v === GEM)).toBe(true);
  });

  it("keeps clashes off every board but the touch one", () => {
    for (const s of STRIPS)
      if (s.rule !== "touch")
        expect(stepsOf(s).every((st) => st.bad.length === 0)).toBe(true);
  });

  it("taps each board under its band, and the last tap stays", () => {
    expect(TAPS).toHaveLength(12);
    expect(BANDS).toEqual([
      { from: 0, to: 1 },
      { from: 2, to: 3 },
      { from: 4, to: 8 },
      { from: 9, to: 11 },
    ]);
    // Reduced motion shows every tap landed: nothing may hang on a "during".
    expect(stepsOf(STRIPS[STRIPS.length - 1] as Strip).at(-1)?.stays).toBe(
      true,
    );
  });

  it("covers each rule once, says how to play, and words every rule", () => {
    expect(new Set(STRIPS.map((s) => s.rule)).size).toBe(4);
    expect(checkText(TEXT)).toEqual([]);
    for (const l of ["en", "vi"] as const)
      for (const s of STRIPS) expect(RULE_TEXT[s.rule][l]).not.toBe("");
  });
});
