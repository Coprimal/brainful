import type { VerifyResult } from "./common.ts";

// The scales rules (Weights) without zod: the level guard, what lies on each
// pan, and the check, for both `scales.ts` and the client's view. A level is a
// few scales with weights fixed on their pans, and a pool of loose weights.
// Every loose weight goes on a pan, so that each scale's two pans weigh the
// same.

export const MAX_SCALES = 3;
/** Fixed weights on one pan. */
export const MAX_FIXED = 4;
export const MAX_POOL = 8;
export const MAX_WEIGHT = 20;

export type Pan = "L" | "R";
export type Scale = { left: number[]; right: number[] };
export type ScalesData = { scales: Scale[]; pool: number[] };
/** Where a loose weight lies. */
export type Spot = { scale: number; pan: Pan };

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const areWeights = (v: unknown, most: number): v is number[] =>
  Array.isArray(v) &&
  v.length <= most &&
  v.every((n) => Number.isInteger(n) && n >= 1 && n <= MAX_WEIGHT);

const sum = (list: readonly number[]) => list.reduce((s, n) => s + n, 0);

/** Why `data` is no playable level, or null when it is. Cheap: no search. */
export function levelProblem(data: unknown): string | null {
  if (!isRecord(data)) return "not-an-object";
  const { scales, pool } = data;
  if (!Array.isArray(scales) || scales.length < 1 || scales.length > MAX_SCALES)
    return "scale-count";
  let total = 0;
  for (const s of scales) {
    if (!isRecord(s)) return "bad-scale";
    if (!areWeights(s.left, MAX_FIXED) || !areWeights(s.right, MAX_FIXED))
      return "bad-pan";
    // Nothing on either side: no way to tell what belongs there.
    if (s.left.length + s.right.length === 0) return "empty-scale";
    total += sum(s.left) + sum(s.right);
  }
  if (!areWeights(pool, MAX_POOL) || pool.length === 0) return "bad-pool";
  // Two equal halves on every scale make an even total.
  return (total + sum(pool)) % 2 === 0 ? null : "odd-total";
}

/** What each scale's [left, right] pan weighs; null = not on a pan. */
export function sumsOf(
  d: ScalesData,
  place: readonly (Spot | null)[],
): [number, number][] {
  const sums = d.scales.map((s): [number, number] => [
    sum(s.left),
    sum(s.right),
  ]);
  for (const [k, p] of place.entries()) {
    const on = p && sums[p.scale];
    if (on) on[p.pan === "L" ? 0 : 1] += d.pool[k] ?? 0;
  }
  return sums;
}

/** `verify` after parsing: every weight on a pan, every scale level. */
export function check(
  d: ScalesData,
  place: readonly (Spot | null)[],
): VerifyResult {
  if (place.length !== d.pool.length || place.some((p) => !p))
    return { ok: false, reason: "weight-count" };
  if (place.some((p) => !d.scales[p?.scale ?? -1]))
    return { ok: false, reason: "no-such-scale" };
  return sumsOf(d, place).every(([l, r]) => l === r)
    ? { ok: true }
    : { ok: false, reason: "not-level" };
}
