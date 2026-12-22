import { describe, expect, it } from "vitest";
import { checkText } from "../../src/client/help/script.ts";
import {
  BANDS,
  givenBlocks,
  isTap,
  KINDS,
  piecesOf,
  RULE_TEXT,
  STRIPS,
  type Strip,
  stepsOf,
  TAPS,
  TEXT,
  targetsOf,
} from "../../src/client/types/blocks/guide-data.ts";
import { reasons } from "../../src/client/types/blocks/logic.ts";
import { rectsOf } from "../../src/core/rect.ts";
import { check } from "../../src/core/types/blocks-sim.ts";

const strip = (rule: string) => STRIPS.find((s) => s.rule === rule) as Strip;

/** A strip as core level data. */
const dataOf = (s: Strip) => ({ w: s.w, h: s.h, clues: [...s.clues] });

/** The blocks on a strip when its moves are done. */
const finalBlocks = (s: Strip) => stepsOf(s).at(-1)?.blocks ?? givenBlocks(s);

/** Every rule a strip's blocks break at some point, givens included. */
const broken = (s: Strip) =>
  new Set(
    [reasons(s, givenBlocks(s)), ...stepsOf(s).map((st) => st.reasons)]
      .flat()
      .filter((r) => r !== null),
  );

describe("blocks guide data", () => {
  it("ends every board solved by the game's rules", () => {
    for (const s of STRIPS) {
      expect(s.clues.reduce((sum, c) => sum + c.n, 0)).toBe(s.w * s.h);
      expect(check(dataOf(s), rectsOf(finalBlocks(s)))).toEqual({ ok: true });
    }
  });

  it("shows the one-number rule alone: the wrong block holds two numbers", () => {
    expect([...broken(strip("one"))]).toEqual(["two-clues"]);
  });

  it("shows the size rule alone: the wrong block has the wrong size", () => {
    expect([...broken(strip("size"))]).toEqual(["area"]);
  });

  it("shows the cover rule alone: no red block, a gap until the last tap", () => {
    const s = strip("cover");
    expect(broken(s).size).toBe(0);
    expect(check(dataOf(s), rectsOf(givenBlocks(s)))).toEqual({
      ok: false,
      reason: "gap",
    });
    const steps = stepsOf(s);
    for (const st of steps.slice(0, -1))
      expect(check(dataOf(s), rectsOf(st.blocks))).toEqual({
        ok: false,
        reason: "gap",
      });
    expect(isTap(s.moves.at(-1) ?? [0, 0, 1, 0])).toBe(true);
  });

  it("removes or replaces every red block before the board ends", () => {
    for (const s of STRIPS)
      for (const p of piecesOf(s)) {
        if (p.err) expect(p.until).toBeDefined();
        else expect(p.until).toBeUndefined();
      }
  });

  it("shows a tap that takes a block away and one that puts a 1 x 1 down", () => {
    const one = stepsOf(strip("one"));
    const tapIndex = strip("one").moves.findIndex((m) => isTap(m));
    expect(
      (one[tapIndex]?.blocks.length ?? 0) <
        (one[tapIndex - 1]?.blocks.length ?? 0),
    ).toBe(true);
    const cover = finalBlocks(strip("cover"));
    expect(cover.at(-1)).toMatchObject({ w: 1, h: 1 });
  });

  it("plays each board under its band; a drag is two targets", () => {
    expect(TAPS).toHaveLength(KINDS.length);
    expect(new Set(TAPS).size).toBe(TAPS.length);
    let at = 0;
    STRIPS.forEach((s, k) => {
      const n = targetsOf(s, k).length;
      expect(n).toBe(s.moves.reduce((sum, m) => sum + (isTap(m) ? 1 : 2), 0));
      expect(BANDS[k]).toEqual({ from: at, to: at + n - 1 });
      at += n;
    });
    // Each drag's end follows its start.
    KINDS.forEach((kind, i) => {
      if (kind === "end") expect(KINDS[i - 1]).toBe("start");
      if (kind === "start") expect(KINDS[i + 1]).toBe("end");
    });
    // Reduced motion shows every target landed: the last block stays.
    const last = piecesOf(STRIPS[STRIPS.length - 1] as Strip).at(-1);
    expect(last?.until).toBeUndefined();
  });

  it("covers each rule once, says how to play, and words every rule", () => {
    expect(new Set(STRIPS.map((s) => s.rule)).size).toBe(3);
    expect(checkText(TEXT)).toEqual([]);
    for (const l of ["en", "vi"] as const)
      for (const s of STRIPS) expect(RULE_TEXT[l][s.rule]).not.toBe("");
  });
});
