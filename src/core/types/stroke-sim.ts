import type { VerifyResult } from "./common.ts";

// The stroke rules without zod (One Stroke), for `stroke.ts` and the client's
// view, whose lazy chunk must not carry zod: the level guard, the walk's check
// and whether a walk begun can still be finished.
//
// A level is a figure: dots on a small grid and straight lines between two of
// them; lines may cross. The answer is a walk: the dots in order, each joined
// to the one before by a line, every line used exactly once. By Euler, such a
// walk exists when the figure is in one piece and at most two dots have an odd
// number of lines, so nothing here needs a search.

/** Dots sit on whole x and y from 0 to MAX_AT. */
export const MAX_AT = 6;
export const MAX_DOTS = 16;
export const MAX_LINES = 30;
/** A walk has one dot more than the lines it uses. */
export const MAX_WALK = MAX_LINES + 1;
/** A line keeps this far from the other dots, so that a drag along it never
 * comes near one of them. */
export const CLEAR = 0.4;

export type Dot = { x: number; y: number };
/** A level's `data`: `lines` are pairs of indices into `dots`. */
export type StrokeData = { dots: Dot[]; lines: [number, number][] };
/** The dots walked through, by index. */
export type Walk = readonly number[];

const isInt = (v: unknown, max: number): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= max;
const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** How far `p` is from the line between `a` and `b`. */
export function distance(a: Dot, b: Dot, p: Dot): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const far = dx * dx + dy * dy;
  const along = far && ((p.x - a.x) * dx + (p.y - a.y) * dy) / far;
  const k = Math.min(Math.max(along, 0), 1);
  return Math.hypot(a.x + k * dx - p.x, a.y + k * dy - p.y);
}

/** The line between two dots, either way round, or -1. */
export const lineBetween = (d: StrokeData, a: number, b: number): number =>
  d.lines.findIndex(([p, q]) => (p === a && q === b) || (p === b && q === a));

/** Which lines a walk has used. */
export function usedBy(d: StrokeData, walk: Walk): boolean[] {
  const used = d.lines.map(() => false);
  for (let i = 1; i < walk.length; i++) {
    const line = lineBetween(d, walk[i - 1] as number, walk[i] as number);
    if (line >= 0) used[line] = true;
  }
  return used;
}

/** The dots a walk can go on to: joined to its last dot by an unused line. */
export function waysOn(d: StrokeData, walk: Walk): number[] {
  const at = walk[walk.length - 1];
  const used = usedBy(d, walk);
  return d.lines.flatMap(([a, b], i) =>
    used[i] ? [] : a === at ? b : b === at ? a : [],
  );
}

/** Whether the lines a walk has left can all still be drawn in one go. */
export function canFinish(d: StrokeData, walk: Walk): boolean {
  const used = usedBy(d, walk);
  const left = d.lines.filter((_, i) => !used[i]);
  const from = walk[walk.length - 1] ?? left[0]?.[0];
  if (from === undefined || left.length === 0) return left.length === 0;
  const count = d.dots.map(() => 0);
  for (const [a, b] of left) {
    count[a] = (count[a] ?? 0) + 1;
    count[b] = (count[b] ?? 0) + 1;
  }
  const odd = count.flatMap((n, i) => (n % 2 ? i : []));
  if (odd.length > 2) return false;
  if (walk.length > 0 && odd.length > 0 && !odd.includes(from)) return false;
  // Every line left must be reachable from here.
  const seen = new Set([from]);
  for (const dot of seen)
    for (const [a, b] of left) {
      if (a === dot) seen.add(b);
      if (b === dot) seen.add(a);
    }
  return left.every(([a]) => seen.has(a));
}

/** Why `data` is not a playable level, or null when it is. Never throws. */
export function levelProblem(data: unknown): string | null {
  if (!isRecord(data)) return "not-an-object";
  const { dots, lines } = data;
  if (!Array.isArray(dots) || dots.length < 2 || dots.length > MAX_DOTS)
    return "dot-count";
  const spots = new Set<string>();
  for (const p of dots) {
    if (!isRecord(p) || !isInt(p.x, MAX_AT) || !isInt(p.y, MAX_AT))
      return "bad-dot";
    spots.add(`${p.x},${p.y}`);
  }
  if (spots.size < dots.length) return "duplicate-dot";
  if (!Array.isArray(lines) || lines.length < 1 || lines.length > MAX_LINES)
    return "line-count";
  const pairs = new Set<string>();
  for (const l of lines) {
    if (!Array.isArray(l) || l.length !== 2) return "bad-line";
    const [a, b] = l;
    if (!isInt(a, dots.length - 1) || !isInt(b, dots.length - 1) || a === b)
      return "bad-line";
    pairs.add(a < b ? `${a},${b}` : `${b},${a}`);
    for (const [i, p] of dots.entries())
      if (i !== a && i !== b && distance(dots[a], dots[b], p) < CLEAR)
        return "line-near-dot";
  }
  if (pairs.size < lines.length) return "duplicate-line";
  const d = data as StrokeData;
  if (d.dots.some((_, i) => !d.lines.some((l) => l.includes(i))))
    return "loose-dot";
  // A board with no width or height can't be pressed.
  if (d.dots.every((p) => p.x === d.dots[0]?.x)) return "flat";
  if (d.dots.every((p) => p.y === d.dots[0]?.y)) return "flat";
  return canFinish(d, []) ? null : "no-walk";
}

/** Whether a walk draws the whole figure. Data must have passed the guard. */
export function check(d: StrokeData, walk: Walk): VerifyResult {
  const used = new Set<number>();
  for (let i = 1; i < walk.length; i++) {
    const line = lineBetween(d, walk[i - 1] as number, walk[i] as number);
    if (line < 0) return { ok: false, reason: "no-line" };
    if (used.has(line)) return { ok: false, reason: "line-twice" };
    used.add(line);
  }
  return used.size === d.lines.length
    ? { ok: true }
    : { ok: false, reason: "lines-left" };
}
