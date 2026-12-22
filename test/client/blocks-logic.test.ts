import { describe, expect, it } from "vitest";
import e01 from "../../levels/blocks/k-e01.json";
import h01 from "../../levels/blocks/k-h01.json";
import m01 from "../../levels/blocks/k-m01.json";
import {
  type Block,
  blockAt,
  complete,
  covers,
  nextHint,
  overlaps,
  pickTint,
  place,
  reasons,
  regionMap,
  removeAt,
  reviewBlocks,
} from "../../src/client/types/blocks/logic.ts";
import { inRect, rectOf, rectsOf } from "../../src/core/rect.ts";
import { type BlocksData, check } from "../../src/core/types/blocks-sim.ts";
import { solve } from "../../src/core/types/blocks-solve.ts";

const LEVELS = { "k-e01": e01, "k-m01": m01, "k-h01": h01 };

/** A 3 x 2 board: a 4 (2 x 2 on the left) and a 2 (the right column). */
const SMALL: BlocksData = {
  w: 3,
  h: 2,
  clues: [
    { x: 0, y: 0, n: 4 },
    { x: 2, y: 1, n: 2 },
  ],
};

const placeAll = (rects: { x: number; y: number; w: number; h: number }[]) =>
  rects.reduce<Block[]>((bs, r) => place(bs, r), []);

/** Applies hints until none is left (a bounded number of times). */
function playHints(data: BlocksData, start: readonly Block[]) {
  let blocks = start;
  let n = 0;
  for (; n < 4 * data.w * data.h; n++) {
    const h = nextHint(data, blocks);
    if (!h) break;
    blocks =
      h.kind === "remove"
        ? removeAt(blocks, h.rect.x, h.rect.y)
        : place(blocks, h.rect);
  }
  return { blocks, n };
}

describe("blocks rect helpers", () => {
  it("normalizes two corners in any order to one rectangle", () => {
    const r = { x: 1, y: 0, w: 3, h: 2 };
    expect(rectOf({ x: 1, y: 0 }, { x: 3, y: 1 })).toEqual(r);
    expect(rectOf({ x: 3, y: 1 }, { x: 1, y: 0 })).toEqual(r);
    expect(rectOf({ x: 3, y: 0 }, { x: 1, y: 1 })).toEqual(r);
    expect(rectOf({ x: 2, y: 2 }, { x: 2, y: 2 })).toEqual({
      x: 2,
      y: 2,
      w: 1,
      h: 1,
    });
  });

  it("tells cells inside a rectangle and overlapping rectangles", () => {
    const r = { x: 1, y: 1, w: 2, h: 3 };
    expect(inRect(r, 1, 1)).toBe(true);
    expect(inRect(r, 2, 3)).toBe(true);
    expect(inRect(r, 3, 1)).toBe(false);
    expect(inRect(r, 1, 4)).toBe(false);
    expect(overlaps(r, { x: 2, y: 3, w: 4, h: 1 })).toBe(true);
    expect(overlaps(r, { x: 3, y: 1, w: 1, h: 3 })).toBe(false);
  });

  it("replaces the blocks a new one overlaps, so the board never overlaps", () => {
    const a = placeAll([
      { x: 0, y: 0, w: 2, h: 1 },
      { x: 2, y: 0, w: 1, h: 2 },
      { x: 0, y: 1, w: 1, h: 1 },
    ]);
    const b = place(a, { x: 1, y: 0, w: 2, h: 1 });
    expect(rectsOf(b)).toEqual([
      { x: 1, y: 0, w: 2, h: 1 },
      { x: 0, y: 1, w: 1, h: 1 },
    ]);
    for (const p of b)
      for (const q of b) if (p !== q) expect(overlaps(p, q)).toBe(false);
  });

  it("removes the block on a cell, and nothing on an empty cell", () => {
    const a = placeAll([{ x: 0, y: 0, w: 2, h: 2 }]);
    expect(blockAt(a, 1, 1)).toBe(a[0]);
    expect(removeAt(a, 1, 1)).toEqual([]);
    expect(removeAt(a, 2, 0)).toBe(a);
  });

  it("gives a block a tint no block it touches has", () => {
    const a = placeAll([
      { x: 0, y: 0, w: 1, h: 2 },
      { x: 1, y: 0, w: 2, h: 1 },
    ]);
    const r = { x: 1, y: 1, w: 2, h: 1 };
    const t = pickTint(a, r);
    expect(t).toBeGreaterThanOrEqual(1);
    expect(t).toBeLessThanOrEqual(9);
    expect(a.map((b) => b.tint)).not.toContain(t);
    // Placing keeps the other blocks' tints.
    const b = place(a, r);
    expect(b.slice(0, 2).map((x) => x.tint)).toEqual(a.map((x) => x.tint));
  });

  it("maps each block to its own region id and its tint, 0 off any block", () => {
    const a = placeAll([
      { x: 0, y: 0, w: 2, h: 1 },
      { x: 2, y: 0, w: 1, h: 2 },
    ]);
    const map = regionMap(SMALL, a);
    expect(map[1]?.[0]).toBe(0);
    expect(map[0]?.[0]).toBe(map[0]?.[1]);
    expect(map[0]?.[0]).not.toBe(map[0]?.[2]);
    expect((((map[0]?.[2] ?? 0) - 1) % 9) + 1).toBe(a[1]?.tint);
  });
});

describe("blocks rule breaks", () => {
  it("names one reason per block: no number, two numbers, wrong size", () => {
    const rects = [
      { x: 0, y: 0, w: 3, h: 1 }, // the 4, but 3 cells
      { x: 0, y: 1, w: 2, h: 1 }, // no number
      { x: 2, y: 1, w: 1, h: 1 }, // the 2, but 1 cell
    ];
    expect(reasons(SMALL, rects)).toEqual(["area", "no-clue", "area"]);
    expect(reasons(SMALL, [{ x: 0, y: 0, w: 3, h: 2 }])).toEqual(["two-clues"]);
    expect(
      reasons(SMALL, [
        { x: 0, y: 0, w: 2, h: 2 },
        { x: 2, y: 0, w: 1, h: 2 },
      ]),
    ).toEqual([null, null]);
  });

  it("is complete only when the board is covered and no block is red", () => {
    const good = [
      { x: 0, y: 0, w: 2, h: 2 },
      { x: 2, y: 0, w: 1, h: 2 },
    ];
    expect(covers(SMALL, good)).toBe(true);
    expect(complete(SMALL, good)).toBe(true);
    expect(check(SMALL, rectsOf(good)).ok).toBe(true);
    expect(covers(SMALL, good.slice(0, 1))).toBe(false);
    expect(complete(SMALL, good.slice(0, 1))).toBe(false);
    // Covered, but with the wrong sizes: no submit.
    const bad = [
      { x: 0, y: 0, w: 3, h: 1 },
      { x: 0, y: 1, w: 3, h: 1 },
    ];
    expect(covers(SMALL, bad)).toBe(true);
    expect(complete(SMALL, bad)).toBe(false);
  });

  it("submits plain rects only (the submission schema is strict)", () => {
    const out = rectsOf(placeAll([{ x: 2, y: 0, w: 1, h: 2 }]));
    expect(out).toEqual([{ x: 2, y: 0, w: 1, h: 2 }]);
    expect(Object.keys(out[0] ?? {}).sort()).toEqual(["h", "w", "x", "y"]);
  });
});

describe("blocks hints and review", () => {
  for (const [id, level] of Object.entries(LEVELS)) {
    const data = level.data as BlocksData;

    it(`${id}: hints solve the level from an empty board`, () => {
      const { blocks, n } = playHints(data, []);
      expect(n).toBe(solve(data)?.length);
      expect(check(data, rectsOf(blocks)).ok).toBe(true);
    });

    it(`${id}: a hint first removes a wrong block, then places`, () => {
      const sol = solve(data) ?? [];
      const right = sol[0];
      expect(right).toBeDefined();
      if (!right) return;
      // A wrong block: the first solution block one cell wider or narrower.
      const wrong =
        right.x + right.w < data.w
          ? { ...right, w: right.w + 1 }
          : { ...right, x: right.x - 1, w: right.w + 1 };
      const start = place(place([], sol[sol.length - 1] ?? right), wrong);
      const h = nextHint(data, start);
      expect(h?.kind).toBe("remove");
      expect(h?.rect).toEqual(wrong);
      const { blocks } = playHints(data, start);
      expect(check(data, rectsOf(blocks)).ok).toBe(true);
    });
  }

  it("gives no hint on a solved board", () => {
    const data = e01 as unknown as { data: BlocksData };
    const sol = solve(data.data) ?? [];
    expect(nextHint(data.data, placeAll(sol))).toBeNull();
  });

  it("reviews a valid submission as tinted blocks, else an empty board", () => {
    const data = m01.data as BlocksData;
    const sol = solve(data) ?? [];
    const blocks = reviewBlocks(data, { rects: sol });
    expect(rectsOf(blocks)).toEqual(rectsOf(sol));
    expect(blocks.every((b) => b.tint >= 1 && b.tint <= 9)).toBe(true);
    expect(reviewBlocks(data, { rects: sol.slice(1) })).toEqual([]);
    expect(reviewBlocks(data, null)).toEqual([]);
  });
});
