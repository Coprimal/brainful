import type { VerifyResult } from "./common.ts";

// The rules of the blocks type: a w x h grid (sides 4..10) with numbered
// clues. Cut the whole grid into rectangles, each holding exactly one clue
// whose number is its area. Pure, no zod, never throws.

export const MIN_SIDE = 4;
export const MAX_SIDE = 10;
export const MAX_CELLS = MAX_SIDE * MAX_SIDE;

export type Clue = { x: number; y: number; n: number };
export type BlocksData = { w: number; h: number; clues: Clue[] };
/** A rectangle: top-left cell (x, y), w columns wide, h rows high. */
export type Rect = { x: number; y: number; w: number; h: number };

const isInt = (v: unknown): v is number => Number.isInteger(v);

/** A string problem with the level data, or undefined. Never throws. */
export function levelProblem(data: unknown): string | undefined {
  const { w, h, clues } = (data ?? {}) as Partial<Record<string, unknown>>;
  if (!isInt(w) || !isInt(h)) return "size must be integers";
  if (w < MIN_SIDE || w > MAX_SIDE || h < MIN_SIDE || h > MAX_SIDE)
    return `size must be ${MIN_SIDE}..${MAX_SIDE}`;
  if (!Array.isArray(clues) || clues.length === 0) return "need a clue";
  if (clues.length > w * h) return "more clues than cells";
  const seen = new Set<number>();
  let sum = 0;
  for (const c of clues as unknown[]) {
    const { x, y, n } = (c ?? {}) as Partial<Record<string, unknown>>;
    if (!isInt(x) || !isInt(y) || !isInt(n) || n < 1) return "bad clue";
    if (x < 0 || y < 0 || x >= w || y >= h) return "clue out of range";
    if (seen.has(y * w + x)) return "two clues on one cell";
    seen.add(y * w + x);
    sum += n;
  }
  if (sum !== w * h) return "the clues must add up to w x h";
  return undefined;
}

/** Whether `v` is a rectangle of whole cells inside a w x h board. */
function isRect(v: unknown, w: number, h: number): v is Rect {
  const r = (v ?? {}) as Partial<Record<string, unknown>>;
  return (
    isInt(r.x) &&
    isInt(r.y) &&
    isInt(r.w) &&
    isInt(r.h) &&
    r.x >= 0 &&
    r.y >= 0 &&
    r.w >= 1 &&
    r.h >= 1 &&
    r.x + r.w <= w &&
    r.y + r.h <= h
  );
}

/**
 * Check submitted rectangles against a level. Order, each over all the rects
 * so the order of the rects never matters: out-of-board (not a list of whole
 * rectangles inside the board), overlap, gap (a cell no rect covers),
 * no-clue, two-clues, area (a rect's area differs from its clue). Never throws.
 */
export function check(data: BlocksData, rects: unknown): VerifyResult {
  const { w, h, clues } = data;
  if (!Array.isArray(rects) || !rects.every((r) => isRect(r, w, h)))
    return { ok: false, reason: "out-of-board" };
  const cover = new Int16Array(w * h).fill(-1);
  for (let i = 0; i < rects.length; i++) {
    const r = rects[i] as Rect;
    for (let y = r.y; y < r.y + r.h; y++)
      for (let x = r.x; x < r.x + r.w; x++) {
        if (cover[y * w + x] !== -1) return { ok: false, reason: "overlap" };
        cover[y * w + x] = i;
      }
  }
  if (cover.includes(-1)) return { ok: false, reason: "gap" };
  // Per rect: how many clues it holds, and the n of the last one.
  const count = new Array<number>(rects.length).fill(0);
  const n = new Array<number>(rects.length).fill(0);
  for (const c of clues) {
    const i = cover[c.y * w + c.x] as number;
    count[i] = (count[i] as number) + 1;
    n[i] = c.n;
  }
  if (count.includes(0)) return { ok: false, reason: "no-clue" };
  if (count.some((k) => k > 1)) return { ok: false, reason: "two-clues" };
  const areas = rects.map((r: Rect) => r.w * r.h);
  if (areas.some((a, i) => a !== n[i])) return { ok: false, reason: "area" };
  return { ok: true };
}
