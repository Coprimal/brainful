import type { Gem, GemsData } from "./gems-sim.ts";
import { levelProblem } from "./gems-sim.ts";

// Counts every candidate cell tried, pruned or not, so it bounds the work.
// With the region rule ignored, a full 9x9 search tries 1,079,028 cells, so
// a valid level never spends it: it guards against future changes.
const BUDGET = 2_000_000;

type Search = { found: number; spent: boolean; first: Gem[] | null };

/** Row-by-row backtracking for up to `limit` solutions; keeps the first. */
function search(d: GemsData, limit: number): Search {
  const { n } = d;
  const letters = [...new Set(d.regions.join(""))];
  const region = new Int8Array(n * n);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++)
      region[y * n + x] = letters.indexOf(
        (d.regions[y] as string)[x] as string,
      );

  const cols = new Array<number>(n).fill(-1);
  let colUsed = 0;
  let regionUsed = 0;
  let steps = 0;
  let found = 0;
  let first: Gem[] | null = null;
  const go = (y: number): void => {
    if (y === n) {
      found++;
      if (first === null) first = cols.map((x, r): Gem => [x, r]);
      return;
    }
    const prev = y > 0 ? (cols[y - 1] as number) : -9;
    for (let x = 0; x < n; x++) {
      if (found >= limit || steps > BUDGET) return;
      steps++;
      const g = 1 << (region[y * n + x] as number);
      if (colUsed & (1 << x) || regionUsed & g || Math.abs(x - prev) <= 1)
        continue;
      cols[y] = x;
      colUsed |= 1 << x;
      regionUsed |= g;
      go(y + 1);
      colUsed &= ~(1 << x);
      regionUsed &= ~g;
    }
  };
  go(0);
  return { found, spent: steps > BUDGET, first };
}

/**
 * Count the solutions of a gems level, up to 2. Invalid data gives "none"
 * (it has no solution); a spent step budget gives "unknown".
 */
export function unique(
  data: unknown,
): "unique" | "none" | "multiple" | "unknown" {
  if (levelProblem(data) !== undefined) return "none";
  const { found, spent } = search(data as GemsData, 2);
  if (found > 1) return "multiple";
  if (spent) return "unknown";
  return found === 1 ? "unique" : "none";
}

/** The first solution found (the only one of a unique level), or null. */
export function solve(data: unknown): Gem[] | null {
  if (levelProblem(data) !== undefined) return null;
  return search(data as GemsData, 1).first;
}
