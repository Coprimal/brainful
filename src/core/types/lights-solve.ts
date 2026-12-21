import type { LightsData } from "./lights-sim.ts";
import { levelProblem, lit, MAX_TAPS, reach } from "./lights-sim.ts";

// Solving a lights level is linear algebra over GF(2): taps commute and a
// lantern tapped twice is as if untapped, so a solution is a tap *set* x (each
// cell at most once) with A·x = start XOR target, where A[i][j] = 1 when a tap
// on cell j switches lantern i. Gaussian elimination finds every such set.
//
// Bounded: at most 64 cells, so elimination is at most 64 x 64 x 65 steps.
// A tap set with no effect is fixed by its first row (each later row is then
// forced, as in "chasing the lights" down the board), so the null space has
// dimension at most min(w, h) <= 8 and there are at most 256 solution sets.

/** Every tap set (cell indices, row-major) that turns `start` into `target`. */
function solutionSets(d: LightsData): number[][] {
  const n = d.w * d.h;
  const want = lit(d.target);
  const diff = lit(d.start).map((v, i) => v !== want[i]);
  // Row i: which taps switch lantern i, then the right-hand side at index n.
  const rows: Uint8Array[] = [];
  for (let i = 0; i < n; i++) {
    const row = new Uint8Array(n + 1);
    for (const j of reach(d.w, d.h, i)) row[j] = 1; // A is symmetric
    row[n] = diff[i] ? 1 : 0;
    rows.push(row);
  }
  // Reduced row echelon form; pivotOf[r] is row r's pivot column.
  const pivotOf: number[] = [];
  for (let c = 0; c < n; c++) {
    const r0 = pivotOf.length;
    const p = rows.findIndex((row, r) => r >= r0 && row[c] === 1);
    if (p === -1) continue;
    [rows[r0], rows[p]] = [rows[p] as Uint8Array, rows[r0] as Uint8Array];
    const pivot = rows[r0] as Uint8Array;
    for (const row of rows)
      if (row !== pivot && row[c] === 1)
        for (let k = c; k <= n; k++)
          row[k] = (row[k] as number) ^ (pivot[k] as number);
    pivotOf.push(c);
  }
  // A zero row with a 1 on the right: the target cannot be reached.
  for (let r = pivotOf.length; r < n; r++)
    if ((rows[r] as Uint8Array)[n] === 1) return [];
  const isPivot = new Uint8Array(n);
  for (const c of pivotOf) isPivot[c] = 1;
  const free: number[] = [];
  for (let c = 0; c < n; c++) if (!isPivot[c]) free.push(c);
  // Each choice of the free taps forces the pivot taps.
  const sets: number[][] = [];
  for (let m = 0; m < 1 << free.length; m++) {
    const x = new Uint8Array(n);
    free.forEach((c, b) => {
      x[c] = (m >> b) & 1;
    });
    pivotOf.forEach((c, r) => {
      const row = rows[r] as Uint8Array;
      let v = row[n] as number;
      for (const f of free) v ^= (row[f] as number) & (x[f] as number);
      x[c] = v;
    });
    const set: number[] = [];
    for (let i = 0; i < n; i++) if (x[i]) set.push(i);
    sets.push(set);
  }
  return sets;
}

/** The smallest solution set within `maxTaps`, or null; and how many sets. */
function search(d: LightsData): { count: number; best: number[] | null } {
  const sets = solutionSets(d);
  const cap = Math.min(d.maxTaps ?? MAX_TAPS, MAX_TAPS);
  let best: number[] | null = null;
  for (const s of sets)
    if (s.length <= cap && (best === null || s.length < best.length)) best = s;
  return { count: sets.length, best };
}

/**
 * Whether a lights level has exactly one solution tap set. Invalid data gives
 * "none". "none" also when no set reaches the target, or the smallest one
 * needs more than `maxTaps` taps (any tap list that reaches the target taps
 * every cell of some set an odd number of times, so it is at least that
 * long). Otherwise "multiple" when more than one set reaches the target (the
 * toggle matrix is singular), even if only one of them fits `maxTaps`: verify
 * accepts any tap list that reaches the target, and a level whose uniqueness
 * hangs on the cap is fragile. Never "unknown": the work is bounded.
 */
export function unique(
  data: unknown,
): "unique" | "none" | "multiple" | "unknown" {
  if (levelProblem(data) !== undefined) return "none";
  const { count, best } = search(data as LightsData);
  if (best === null) return "none";
  return count === 1 ? "unique" : "multiple";
}

/**
 * The smallest tap set within `maxTaps` (the only one of a unique level) as
 * [x, y] taps in reading order, or null when there is none.
 */
export function solve(data: unknown): [number, number][] | null {
  if (levelProblem(data) !== undefined) return null;
  const d = data as LightsData;
  const { best } = search(d);
  if (best === null) return null;
  return best.map((i): [number, number] => [i % d.w, Math.floor(i / d.w)]);
}
