import {
  canFinish,
  levelProblem,
  type StrokeData,
  type Walk,
  waysOn,
} from "./stroke-sim.ts";

// The way to draw a stroke figure, and how soon a wrong turn shows.

/** `walk` carried on to the end, or null when it can't be. No search: a step
 * that keeps the rest drawable is always there. */
export function finish(d: StrokeData, walk: Walk): number[] | null {
  if (!canFinish(d, walk)) return null;
  const out = [...walk];
  if (out.length === 0) {
    const start = d.dots.findIndex((_, i) => canFinish(d, [i]));
    if (start < 0) return null;
    out.push(start);
  }
  for (;;) {
    const to = waysOn(d, out).find((n) => canFinish(d, [...out, n]));
    if (to === undefined) return out;
    out.push(to);
  }
}

/** A wrong turn that runs out within this many lines is seen at a glance. */
const GLANCE = 3;
/** Positions looked at before giving up. */
const BUDGET = 20_000;

/** The most lines that can still be drawn from here, up to `most`. */
function longest(d: StrokeData, walk: Walk, most: number): number {
  if (most === 0) return 0;
  let best = 0;
  for (const n of waysOn(d, walk))
    best = Math.max(best, 1 + longest(d, [...walk, n], most - 1));
  return best;
}

/**
 * Whether a figure can be drawn without a guess: where to start is plain (a
 * loose end, or anywhere), and every wrong turn on the way runs out at once
 * (within GLANCE lines, the turn included).
 */
export function direct(data: unknown): boolean {
  if (levelProblem(data)) return false;
  const d = data as StrokeData;
  const lines = d.dots.map((_, i) => d.lines.filter((l) => l.includes(i)));
  const starts = d.dots.flatMap((_, i) => (canFinish(d, [i]) ? i : []));
  const anywhere = starts.length === d.dots.length;
  if (!anywhere && starts.some((i) => lines[i]?.length !== 1)) return false;
  let left = BUDGET;
  const clear = (walk: Walk): boolean =>
    left-- > 0 &&
    waysOn(d, walk).every((n) => {
      const next = [...walk, n];
      return canFinish(d, next)
        ? clear(next)
        : longest(d, next, GLANCE) < GLANCE;
    });
  return starts.every((i) => clear([i]));
}
