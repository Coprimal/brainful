import { bare, type Rect, sameRect } from "../../../core/rect.ts";
import { check, findsOf, type SumsData } from "../../../core/types/sums-sim.ts";

// The pure part of the sums board: the rectangles found so far, in the order
// they were found, how each is drawn, and the next hint. No DOM, no i18n.

export type Finds = readonly Rect[];

/** The finds with r added; the same list when it was found before. */
export const addFind = (finds: Finds, r: Rect): Finds =>
  finds.some((f) => sameRect(f, r)) ? finds : [...finds, bare(r)];

/** Whether two outlines would run over each other: both on the same side of
 * the same line, for a part of their way. */
function clash(a: Rect, b: Rect): boolean {
  const xs = a.x < b.x + b.w && b.x < a.x + a.w;
  const ys = a.y < b.y + b.h && b.y < a.y + a.h;
  const upright = a.x === b.x || a.x + a.w === b.x + b.w;
  const level = a.y === b.y || a.y + a.h === b.y + b.h;
  return (ys && upright) || (xs && level);
}

/**
 * How far in each outline is drawn, in steps from 0: the least that keeps it
 * off the ones before it. A later find never moves an earlier one.
 */
export function stepsIn(finds: Finds): number[] {
  const out: number[] = [];
  for (const [i, r] of finds.entries()) {
    const taken = new Set(out.filter((_, j) => clash(finds[j] as Rect, r)));
    let step = 0;
    while (taken.has(step)) step++;
    out[i] = step;
  }
  return out;
}

/** The smallest rectangle not found yet, or null. */
export function nextHint(d: SumsData, finds: Finds): Rect | null {
  const left = findsOf(d).filter((r) => !finds.some((f) => sameRect(f, r)));
  return left.sort((a, b) => a.w * a.h - b.w * b.h)[0] ?? null;
}

/** A submission's rectangles, only when the core rules accept them. */
export function reviewFinds(d: SumsData, submission: unknown): Finds {
  const rects = (submission as { rects?: unknown } | null)?.rects;
  return check(d, rects).ok ? (rects as Rect[]).map(bare) : [];
}
