import { describe, expect, it } from "vitest";
import e01 from "../../levels/pyramid/h-e01.json";
import h01 from "../../levels/pyramid/h-h01.json";
import m01 from "../../levels/pyramid/h-m01.json";
import { checkText } from "../../src/client/help/script.ts";
import {
  DEMO,
  KEYS,
  RULES,
  TEXT,
} from "../../src/client/types/pyramid/guide-data.ts";
import {
  blockAt,
  blockUnder,
  dropAt,
  homeOf,
  isRight,
  nextHint,
  type Play,
  type PyramidData,
  placeAt,
  products,
  put,
  reviewPlay,
  rowUnder,
  spotOf,
  startOf,
  step,
  submissionOf,
  take,
} from "../../src/client/types/pyramid/logic.ts";
import type { Level } from "../../src/core/level.ts";
import { solution, verify } from "../../src/core/types/pyramid.ts";

const MEDIUM: PyramidData = m01.data; // +6 x2 +3 +8 -3 +4 makes 7 and 19
const tap = (d: PyramidData, play: Play, ...ks: number[]) =>
  ks.reduce((now, k) => {
    const next = take(d, now, k);
    if (typeof next === "string") throw new Error(next);
    return next;
  }, play);
/** Presses Hint until the board is solved; the kinds of the hints. */
function finish(d: PyramidData, from: Play) {
  const kinds: string[] = [];
  let play = from;
  while (!submissionOf(d, play) && kinds.length < 30) {
    const hint = nextHint(d, play);
    if (!hint) break;
    kinds.push(hint.kind);
    play = hint.play;
  }
  const level = { data: d } as unknown as Level;
  return { kinds, play, ok: verify(level, submissionOf(d, play)).ok };
}

describe("pyramid board", () => {
  it("puts a tapped block on the first free place it fits", () => {
    const start = startOf(MEDIUM);
    // x2 waits behind the first place, which only a + block takes
    const play = tap(MEDIUM, start, 1, 0);
    expect(play.rows[0]).toEqual([0, 1, null]);
    expect(take(MEDIUM, tap(MEDIUM, start, 1, 4), 1)).toBe("first");
    const full = tap(MEDIUM, play, 2);
    expect(full.active).toBe(0);
    expect(take(MEDIUM, full, 3)).toBe("full");
  });

  it("goes on to the next row once a row is right", () => {
    const play = tap(MEDIUM, startOf(MEDIUM), 0, 5, 4);
    expect(isRight(MEDIUM, play, 0)).toBe(true);
    expect(play.active).toBe(1);
    const back = put(MEDIUM, play, 5, null);
    expect(back.active).toBe(0);
    expect(back.order).toEqual([0, 4]);
  });

  it("swaps two blocks, or sends back the one that can't move over", () => {
    const play = tap(MEDIUM, startOf(MEDIUM), 0, 2, 1);
    const swapped = put(MEDIUM, play, 2, { row: 0, place: 0 });
    expect(swapped.rows[0]).toEqual([2, 0, 1]);
    expect(put(MEDIUM, play, 1, { row: 0, place: 0 })).toBe(play);
    const moved = put(MEDIUM, play, 0, { row: 0, place: 2 });
    expect(moved.rows[0]).toEqual([null, 2, 0]);
    expect([...moved.order].sort()).toEqual([0, 2]);
    expect(spotOf(moved, 1)).toBeNull();
  });

  it("finds blocks, rows and places under a point", () => {
    const play = tap(MEDIUM, startOf(MEDIUM), 0);
    for (const k of MEDIUM.blocks.keys())
      expect(blockUnder(MEDIUM, play, blockAt(MEDIUM, play, k))).toBe(k);
    expect(blockUnder(MEDIUM, play, homeOf(0))).toBe(-1);
    const spot = { row: 1, place: 2 };
    const at = placeAt(MEDIUM, spot);
    expect(rowUnder(MEDIUM, at)).toBe(1);
    expect(dropAt(MEDIUM, at, at)).toEqual(spot);
    expect(dropAt(MEDIUM, homeOf(3), homeOf(3))).toBeNull();
  });

  it("walks the pyramid with the arrows", () => {
    expect(step(MEDIUM, -1, "D")).toBe(0);
    expect(step(MEDIUM, 0, "D")).toBe(1);
    expect(step(MEDIUM, 1, "R")).toBe(2);
    expect(step(MEDIUM, 2, "R")).toBe(2);
    expect(step(MEDIUM, 2, "D")).toBe(4);
    expect(step(MEDIUM, 5, "U")).toBe(2);
    expect(step(MEDIUM, 4, "D")).toBe(4);
    expect(step(h01.data, 4, "D")).toBe(7);
  });

  it("marks what is multiplied", () => {
    const d = { blocks: ["+8", "+2", "x3", "x2"], targets: [] };
    expect(products(d, [0, 1, 2])).toEqual([[1, 2]]);
    expect(products(d, [1, 2, 3])).toEqual([[0, 2]]);
    expect(products(d, [1, null, 2])).toEqual([[0, 2]]);
    expect(products(d, [null, 2, 3])).toEqual([]);
  });

  it("hints lead to an answer from the start and from wrong rows", () => {
    for (const { data } of [e01, m01, h01]) {
      const { kinds, ok } = finish(data, startOf(data));
      expect(ok).toBe(true);
      expect(new Set(kinds)).toEqual(new Set(["place"]));
    }
    // A full wrong row, and one with several blocks in the way
    const wrong = finish(MEDIUM, tap(MEDIUM, startOf(MEDIUM), 0, 2, 3));
    expect(wrong.kinds).toContain("back");
    expect(wrong.ok).toBe(true);
    const far = finish(h01.data, tap(h01.data, startOf(h01.data), 0, 4, 5));
    expect(far.kinds[0]).toBe("back");
    expect(far.ok).toBe(true);
  });

  it("keeps a right row that differs from the solution's", () => {
    // Two blocks of the same kind: the other +4 is as good
    const d = { blocks: ["+4", "+4", "+1", "+2", "+3", "-5"], targets: [7, 2] };
    const theirs = solution(d)?.rows[0] ?? [];
    const mine = [0, 1].find((k) => !theirs.includes(k)) as number;
    const play = tap(d, startOf(d), mine, 2, 3);
    expect(isRight(d, play, 0)).toBe(true);
    const { kinds, play: end, ok } = finish(d, play);
    expect(ok).toBe(true);
    expect(kinds).not.toContain("back");
    expect(end.rows[0]).toEqual(play.rows[0]);
  });

  it("reviews accepted rows only", () => {
    const right = solution(MEDIUM);
    expect(reviewPlay(MEDIUM, right).rows).toEqual(right?.rows);
    for (const bad of [null, { rows: [null] }, { rows: [["0"]] }, { rows: [] }])
      expect(reviewPlay(MEDIUM, bad)).toEqual(startOf(MEDIUM));
  });
});

describe("pyramid guide", () => {
  it("plays the demo by the game's rules to the end", () => {
    const play = tap(DEMO.d, startOf(DEMO.d), ...DEMO.taps);
    expect(submissionOf(DEMO.d, play)).not.toBeNull();
  });

  it("keeps every text short", () => {
    for (const text of [
      TEXT,
      ...RULES.map((r) => r.text),
      ...KEYS.map((k) => k.text),
    ])
      expect(checkText(text)).toEqual([]);
  });
});
