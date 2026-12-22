import type { Rect } from "../rect.ts";
import type { BlocksData } from "./blocks-sim.ts";
import { levelProblem } from "./blocks-sim.ts";

// Counts every candidate rect tried, fitting or not, so it bounds the search.
// The shipped levels spend under 100 steps and 15,000 random 10x10 boards at
// most about 2,200, so a real level never spends it: it guards against
// hostile data (all of it takes about 0.1 s on a 10x10 board of dominoes).
const BUDGET = 2_000_000;

type Search = { found: number; spent: boolean; first: Rect[] | null };

/**
 * Every rect that can belong to a clue: inside the board, area n, holding
 * that clue and no other. Keyed by its top-left cell. Bounded: at most
 * n x (divisors of n) placements per clue, each read cell by cell, and the
 * n add up to w x h <= 100.
 */
function candidates(d: BlocksData): Rect[][] {
  const { w, h, clues } = d;
  const clueAt = new Int16Array(w * h).fill(-1);
  clues.forEach((c, i) => {
    clueAt[c.y * w + c.x] = i;
  });
  const byCorner: Rect[][] = Array.from({ length: w * h }, () => []);
  clues.forEach((c, i) => {
    for (let rw = 1; rw <= Math.min(c.n, w); rw++) {
      if (c.n % rw !== 0) continue;
      const rh = c.n / rw;
      if (rh > h) continue;
      for (let y = Math.max(0, c.y - rh + 1); y <= Math.min(c.y, h - rh); y++)
        for (let x = Math.max(0, c.x - rw + 1); x <= Math.min(c.x, w - rw); x++)
          if (onlyClue(clueAt, w, { x, y, w: rw, h: rh }, i))
            (byCorner[y * w + x] as Rect[]).push({ x, y, w: rw, h: rh });
    }
  });
  return byCorner;
}

/** Whether clue `i` is the only clue inside `r`. */
function onlyClue(clueAt: Int16Array, w: number, r: Rect, i: number) {
  for (let y = r.y; y < r.y + r.h; y++)
    for (let x = r.x; x < r.x + r.w; x++) {
      const c = clueAt[y * w + x] as number;
      if (c !== -1 && c !== i) return false;
    }
  return true;
}

/**
 * Backtracking on the first uncovered cell in reading order: every cell
 * before it is covered, so only a rect with its top-left there can cover it.
 * Each tiling is found once; up to `limit` of them, keeping the first.
 */
function search(d: BlocksData, limit: number): Search {
  const { w, h } = d;
  const byCorner = candidates(d);
  const used = new Uint8Array(w * h);
  const placed: Rect[] = [];
  let steps = 0;
  let found = 0;
  let first: Rect[] | null = null;
  const paint = (r: Rect, v: number) => {
    for (let y = r.y; y < r.y + r.h; y++)
      used.fill(v, y * w + r.x, y * w + r.x + r.w);
  };
  const fits = (r: Rect) => {
    for (let y = r.y; y < r.y + r.h; y++)
      for (let x = r.x; x < r.x + r.w; x++) if (used[y * w + x]) return false;
    return true;
  };
  const go = (from: number): void => {
    let i = from;
    while (i < w * h && used[i]) i++;
    if (i === w * h) {
      found++;
      if (first === null) first = placed.map((r) => ({ ...r }));
      return;
    }
    for (const r of byCorner[i] as Rect[]) {
      if (found >= limit || steps > BUDGET) return;
      steps++;
      if (!fits(r)) continue;
      paint(r, 1);
      placed.push(r);
      go(i + 1);
      placed.pop();
      paint(r, 0);
    }
  };
  go(0);
  return { found, spent: steps > BUDGET, first };
}

/**
 * Count the solutions of a blocks level, up to 2. Invalid data gives "none"
 * (it has no solution); a spent step budget gives "unknown".
 */
export function unique(
  data: unknown,
): "unique" | "none" | "multiple" | "unknown" {
  if (levelProblem(data) !== undefined) return "none";
  const { found, spent } = search(data as BlocksData, 2);
  if (found > 1) return "multiple";
  if (spent) return "unknown";
  return found === 1 ? "unique" : "none";
}

/** The first solution found (the only one of a unique level), or null. */
export function solve(data: unknown): Rect[] | null {
  if (levelProblem(data) !== undefined) return null;
  return search(data as BlocksData, 1).first;
}
