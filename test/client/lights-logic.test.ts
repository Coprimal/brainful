import { describe, expect, it } from "vitest";
import e01 from "../../levels/lights/l-e01.json";
import h01 from "../../levels/lights/l-h01.json";
import m01 from "../../levels/lights/l-m01.json";
import {
  addTap,
  atCap,
  boardOf,
  hintFrom,
  reviewTaps,
  rowsOf,
  same,
  solvedBy,
  submissionOf,
  tapsLeft,
  targetOf,
} from "../../src/client/types/lights/logic.ts";
import { check, type LightsData } from "../../src/core/types/lights-sim.ts";

const LEVELS = {
  "l-e01": e01.data as LightsData,
  "l-m01": m01.data as LightsData,
  "l-h01": h01.data as LightsData,
};

const dark = (w: number, h: number): LightsData => ({
  w,
  h,
  start: Array.from({ length: h }, () => ".".repeat(w)),
  target: Array.from({ length: h }, () => "*".repeat(w)),
});

/** Follows hints (tapping each hinted lantern) until none is left. */
function playHints(d: LightsData, start: readonly number[]): readonly number[] {
  let taps = start;
  for (let n = 0; n < 2 * d.w * d.h; n++) {
    const h = hintFrom(d, boardOf(d, taps), taps.length);
    if (h?.kind !== "cell") break;
    taps = addTap(d, taps, h.i);
  }
  return taps;
}

describe("lights logic: a tap", () => {
  it("flips a corner and its two neighbours", () => {
    const d = dark(3, 3);
    expect(rowsOf(d, boardOf(d, [0]))).toEqual(["**.", "*..", "..."]);
    expect(rowsOf(d, boardOf(d, [8]))).toEqual(["...", "..*", ".**"]);
  });

  it("flips an edge lantern and its three neighbours", () => {
    const d = dark(3, 3);
    expect(rowsOf(d, boardOf(d, [1]))).toEqual(["***", ".*.", "..."]);
    expect(rowsOf(d, boardOf(d, [3]))).toEqual(["*..", "**.", "*.."]);
  });

  it("flips the plus in the middle, and a second tap flips it back", () => {
    const d = dark(3, 3);
    expect(rowsOf(d, boardOf(d, [4]))).toEqual([".*.", "***", ".*."]);
    expect(same(boardOf(d, [4, 4]), boardOf(d, []))).toBe(true);
  });

  it("ignores a cell off the board", () => {
    const d = dark(3, 3);
    const taps = [4];
    expect(addTap(d, taps, 9)).toBe(taps);
    expect(addTap(d, taps, -1)).toBe(taps);
  });
});

describe("lights logic: the cap", () => {
  it("counts the taps left and blocks a tap at the cap", () => {
    const d = { ...dark(3, 3), maxTaps: 2 };
    expect(tapsLeft(d, 0)).toBe(2);
    const two = addTap(d, addTap(d, [], 0), 1);
    expect(two).toEqual([0, 1]);
    expect(atCap(d, two.length)).toBe(true);
    expect(addTap(d, two, 4)).toBe(two);
  });

  it("caps an uncapped level at verify's limit only", () => {
    const d = dark(3, 3);
    expect(atCap(d, 1000)).toBe(false);
    expect(atCap(d, 2000)).toBe(true);
  });
});

describe("lights logic: the hint", () => {
  it("leads to the picture when followed, on every level", () => {
    for (const d of Object.values(LEVELS)) {
      const taps = playHints(d, []);
      expect(solvedBy(d, taps)).toBe(true);
      expect(check(d, submissionOf(d, taps).taps)).toEqual({ ok: true });
      expect(hintFrom(d, boardOf(d, taps), taps.length)).toBeNull();
    }
  });

  it("leads to the picture after a few stray taps", () => {
    const d = LEVELS["l-m01"];
    const taps = playHints(d, [0, 7, 19]);
    expect(solvedBy(d, taps)).toBe(true);
  });

  it("rings a lantern without tapping it", () => {
    const d = LEVELS["l-e01"];
    const h = hintFrom(d, boardOf(d, []), 0);
    expect(h).toEqual({ kind: "cell", i: 4 });
  });

  it("is stuck when no tap set fits the taps left", () => {
    const d = LEVELS["l-h01"];
    // Thirteen taps on one corner: the cap is reached, the picture is not.
    const corner = Array.from({ length: 13 }, () => 0);
    expect(atCap(d, corner.length)).toBe(true);
    expect(hintFrom(d, boardOf(d, corner), 13)).toEqual({ kind: "stuck" });
    // Twelve stray taps leave one: the 11-tap way no longer fits.
    const stray = [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5];
    expect(tapsLeft(d, stray.length)).toBe(1);
    expect(hintFrom(d, boardOf(d, stray), stray.length)).toEqual({
      kind: "stuck",
    });
  });
});

describe("lights logic: review", () => {
  it("shows a verified solution and drops anything else", () => {
    const d = LEVELS["l-e01"];
    const good = { taps: [[1, 1]] };
    expect(reviewTaps(d, good)).toEqual([4]);
    expect(same(boardOf(d, reviewTaps(d, good)), targetOf(d))).toBe(true);
    expect(reviewTaps(d, { taps: [[0, 0]] })).toEqual([]);
    expect(reviewTaps(d, null)).toEqual([]);
  });
});
