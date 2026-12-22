import {
  canFinish,
  check,
  type Dot,
  distance,
  type StrokeData,
  type Walk,
  waysOn,
} from "../../../core/types/stroke-sim.ts";
import { finish } from "../../../core/types/stroke-solve.ts";

// The pure part of the stroke board: what a tap, a drag and an arrow key do to
// the walk, when it has no way on, and the hint. No DOM, no i18n.

export type { StrokeData, Walk };

/** Room around the figure in its units: a dot on its edge is easy to press. */
export const PAD = 0.7;

/** The figure's corner and size: a level need not begin at 0, 0. */
export function boxOf(d: StrokeData) {
  const xs = d.dots.map((p) => p.x);
  const ys = d.dots.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

/** A press this near a dot is on it. */
const PRESS = 0.6;
/** A drag this near a dot has reached it; under core CLEAR, so a drag along a
 * line reaches only its ends. */
const REACH = 0.35;

/** The dot a press at `p` means, or -1. */
export function dotAt(d: StrokeData, p: Dot): number {
  const far = d.dots.map((o) => Math.hypot(o.x - p.x, o.y - p.y));
  const least = Math.min(...far);
  return least <= PRESS ? far.indexOf(least) : -1;
}

/** One step: along an unused line, or back over the last one. The same walk
 * when `dot` is neither. */
export function step(d: StrokeData, walk: Walk, dot: number): Walk {
  if (waysOn(d, walk).includes(dot)) return [...walk, dot];
  return walk.length > 1 && walk[walk.length - 2] === dot
    ? walk.slice(0, -1)
    : walk;
}

/** A tap: picks the start, moves it while nothing is drawn, else a step. */
export function tap(d: StrokeData, walk: Walk, dot: number): Walk {
  if (dot < 0) return walk;
  if (walk.length === 0) return [dot];
  const next = step(d, walk, dot);
  return next === walk && walk.length === 1 && walk[0] !== dot ? [dot] : next;
}

/** A drag from `from` to `to`: a step at each dot it reached, in order. */
export function follow(d: StrokeData, walk: Walk, from: Dot, to: Dot): Walk {
  const along = (p: Dot) =>
    (p.x - from.x) * (to.x - from.x) + (p.y - from.y) * (to.y - from.y);
  return d.dots
    .flatMap((p, i) => (distance(from, to, p) <= REACH ? { p, i } : []))
    .sort((a, b) => along(a.p) - along(b.p))
    .reduce((w, { i }) => step(d, w, i), walk);
}

/** Where the pen's live line ends while the finger is at `p`: on the unused
 * line that runs most its way. Null when none does. */
export function tailTo(d: StrokeData, walk: Walk, p: Dot): Dot | null {
  const at = d.dots[walk[walk.length - 1] ?? -1];
  if (!at) return null;
  const pull = Math.hypot(p.x - at.x, p.y - at.y);
  let best: Dot | null = null;
  // At least within 45 degrees of the line
  let most = pull * Math.SQRT1_2;
  for (const n of waysOn(d, walk)) {
    const to = d.dots[n] as Dot;
    const dx = to.x - at.x;
    const dy = to.y - at.y;
    const len = Math.hypot(dx, dy);
    const go = ((p.x - at.x) * dx + (p.y - at.y) * dy) / len;
    if (go <= most) continue;
    most = go;
    const k = Math.min(go / len, 1);
    best = { x: at.x + dx * k, y: at.y + dy * k };
  }
  return best;
}

const ARROWS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};
export const isArrow = (key: string) => Object.hasOwn(ARROWS, key);

/**
 * The dot an arrow key goes to. Before the start: the next dot that way from
 * the focus. After: one of the dots the walk can go on to, the best aimed
 * first, and the next one at each press.
 */
export function pick(
  d: StrokeData,
  walk: Walk,
  focus: number,
  key: string,
): number {
  const [ax, ay] = ARROWS[key] ?? [0, 0];
  const from = walk[walk.length - 1] ?? focus;
  const at = d.dots[from];
  if (!at) return focus;
  const begun = walk.length > 0;
  const found = (begun ? waysOn(d, walk) : [...d.dots.keys()])
    .flatMap((i) => {
      const { x, y } = d.dots[i] as Dot;
      const ahead = (x - at.x) * ax + (y - at.y) * ay;
      const aside = Math.abs((x - at.x) * ay) + Math.abs((y - at.y) * ax);
      if (ahead <= 0) return [];
      return { i, cost: begun ? aside / ahead : ahead + 2 * aside };
    })
    .sort((a, b) => a.cost - b.cost)
    .map(({ i }) => i);
  const next = begun ? (found.indexOf(focus) + 1) % (found.length || 1) : 0;
  return found[next] ?? focus;
}

/** No line leads on, yet some are left. */
export const isStuck = (d: StrokeData, walk: Walk): boolean =>
  walk.length > 0 &&
  walk.length <= d.lines.length &&
  waysOn(d, walk).length === 0;

/** The dots whose lines are all drawn. */
export const doneDots = (d: StrokeData, used: readonly boolean[]) =>
  d.dots.map((_, i) => d.lines.every((l, k) => !l.includes(i) || used[k]));

export const isSolved = (d: StrokeData, walk: Walk) => check(d, walk).ok;

/** A review's walk, only when verify accepts it; else none. */
export function reviewWalk(d: StrokeData, submission: unknown): Walk {
  const walk = (submission as { walk?: unknown } | null)?.walk;
  if (!Array.isArray(walk) || !walk.every((n) => Number.isInteger(n)))
    return [];
  return isSolved(d, walk) ? walk : [];
}

/**
 * The walk after a hint: one more line of a way to the end. When there is no
 * such way, back to the last place that had one (`back`); a wrong start is
 * replaced at once (`start`).
 */
export function nextHint(
  d: StrokeData,
  walk: Walk,
): { walk: Walk; kind: "line" | "back" | "start" } {
  let n = walk.length;
  while (n > 0 && !canFinish(d, walk.slice(0, n))) n--;
  if (n > 0 && n < walk.length) return { walk: walk.slice(0, n), kind: "back" };
  const way = finish(d, walk.slice(0, n)) ?? [];
  return {
    walk: way.slice(0, Math.max(n, 1) + 1),
    kind: n < walk.length ? "start" : "line",
  };
}
