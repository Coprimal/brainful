import {
  levelProblem,
  type ScalesData,
  type Spot,
  sumsOf,
} from "./scales-sim.ts";

// Puts the loose weights left on the pans, for the solution, the hints and the
// level check: a depth-first search, the heaviest weight first.

/** Steps before a search gives up. */
export const BUDGET = 50_000;

/** What is left of a budget; several searches may share one. */
export type Steps = { left: number };

/** The loose weights not on a pan yet, the heaviest first. */
export const leftOver = (
  d: ScalesData,
  place: readonly (Spot | null)[],
): number[] =>
  d.pool
    .flatMap((_, k) => (place[k] ? [] : k))
    .sort((a, b) => (d.pool[b] ?? 0) - (d.pool[a] ?? 0) || a - b);

/**
 * The placed weights with the rest added so that every scale is level; "none"
 * when that can't be done, "unknown" when the steps ran out first.
 */
export function complete(
  d: ScalesData,
  place: readonly (Spot | null)[],
  steps: Steps = { left: BUDGET },
): Spot[] | "none" | "unknown" {
  const out = d.pool.map((_, k) => place[k] ?? null);
  const rest = leftOver(d, place);
  /** How much each scale leans right. */
  const lean = sumsOf(d, place).map(([l, r]) => r - l);
  let spare = rest.reduce((s, k) => s + (d.pool[k] ?? 0), 0);

  // `from`: equal weights go to the spots in order, never the same way twice.
  const search = (i: number, from: number): boolean | "unknown" => {
    const k = rest[i];
    if (k === undefined) return lean.every((n) => n === 0);
    if (lean.reduce((s, n) => s + Math.abs(n), 0) > spare) return false;
    if (steps.left-- <= 0) return "unknown";
    const n = d.pool[k] ?? 0;
    const next = rest[i + 1];
    const same = next !== undefined && d.pool[next] === n;
    spare -= n;
    for (let s = from; s < lean.length * 2; s++) {
      const scale = s >> 1;
      const add = s % 2 === 0 ? -n : n;
      lean[scale] = (lean[scale] ?? 0) + add;
      out[k] = { scale, pan: s % 2 === 0 ? "L" : "R" };
      const done = search(i + 1, same ? s : 0);
      if (done) return done;
      lean[scale] = (lean[scale] ?? 0) - add;
    }
    out[k] = null;
    spare += n;
    return false;
  };

  const done = search(0, 0);
  if (done === "unknown") return "unknown";
  return done ? (out as Spot[]) : "none";
}

/** The most loose weights of an easy level. */
const EASY_POOL = 4;

/**
 * Whether one plain rule solves the level: a single scale and a few weights,
 * where the heaviest one left always goes on the lighter pan. Every easy level
 * is like this.
 */
export function direct(data: unknown): boolean {
  if (levelProblem(data)) return false;
  const d = data as ScalesData;
  if (d.scales.length > 1 || d.pool.length > EASY_POOL) return false;
  const [l, r] = sumsOf(d, [])[0] ?? [0, 0];
  let lean = r - l;
  for (const k of leftOver(d, [])) {
    // Level already: nothing says where the next one goes, and either way will
    // do, the two pans being alike.
    lean += lean > 0 ? -(d.pool[k] ?? 0) : (d.pool[k] ?? 0);
  }
  return lean === 0;
}
