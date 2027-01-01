import type { Gem, GemsData } from "./gems-sim.ts";
import { levelProblem } from "./gems-sim.ts";

// Counts every candidate cell tried, pruned or not, so it bounds the work.
// With the region rule ignored, a full 9x9 search tries 1,079,028 cells, so
// a valid level never spends it: it guards against future changes.
const BUDGET = 2_000_000;

type Search = { found: Gem[][]; spent: boolean };

/** Row-by-row backtracking for up to `limit` solutions. */
export function search(d: GemsData, limit: number): Search {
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
  const found: Gem[][] = [];
  const go = (y: number): void => {
    if (y === n) {
      found.push(cols.map((x, r): Gem => [x, r]));
      return;
    }
    const prev = y > 0 ? (cols[y - 1] as number) : -9;
    for (let x = 0; x < n; x++) {
      if (found.length >= limit || steps > BUDGET) return;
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
  return { found, spent: steps > BUDGET };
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
  if (found.length > 1) return "multiple";
  if (spent) return "unknown";
  return found.length === 1 ? "unique" : "none";
}

/** The first solution found (the only one of a unique level), or null. */
export function solve(data: unknown): Gem[] | null {
  if (levelProblem(data) !== undefined) return null;
  return search(data as GemsData, 1).found[0] ?? null;
}

/** A cell of the board that may still hold a gem. */
type Spot = { x: number; y: number; region: string };

const spotsOf = ({ regions }: GemsData): Spot[] =>
  regions.flatMap((row, y) => [...row].map((region, x) => ({ x, y, region })));

/** Whether a gem on one cell forbids one on the other. */
const clash = (a: Spot, b: Spot): boolean =>
  a !== b &&
  (a.x === b.x ||
    a.y === b.y ||
    a.region === b.region ||
    (Math.abs(a.x - b.x) === 1 && Math.abs(a.y - b.y) === 1));

/** Crosses out cells among those in `from`, until nothing more goes. */
function settle(from: readonly Spot[], { n, regions }: GemsData) {
  const lines = [...Array(n).keys()];
  const letters = [...new Set(regions.join(""))];
  let left = from;
  for (let rounds = 0; ; rounds++) {
    const groups: Spot[][] = [
      ...lines.map((x) => left.filter((c) => c.x === x)),
      ...lines.map((y) => left.filter((c) => c.y === y)),
      ...letters.map((region) => left.filter((c) => c.region === region)),
    ];
    const dead = groups.some((group) => group.length === 0);
    const fewer = left.filter(
      (c) => !groups.some((group) => group.every((g) => clash(c, g))),
    );
    if (dead || fewer.length === left.length) {
      return { left, groups, rounds, dead };
    }
    left = fewer;
  }
}

/**
 * Crossing out alone: a cell goes when a gem there would leave a row, a column
 * or a region without a cell for its own. `rounds` is how often that goes over
 * the whole board, each time with what the time before left, and `left` how
 * many cells stay: n when it places every gem, 0 when there is no solution.
 */
export function crossOut(d: GemsData): { rounds: number; left: number } {
  const { left, rounds, dead } = settle(spotsOf(d), d);
  return { rounds, left: dead ? 0 : left.length };
}

/**
 * How many gems have to be tried where crossing out stops, until each of them
 * has led to the solution or nowhere. Only for a board with one solution: one
 * with many takes very long.
 */
export function guessesOf(d: GemsData): number {
  const after = (from: readonly Spot[]): number => {
    const { left, groups, dead } = settle(from, d);
    const [group] = groups
      .filter((g) => g.length > 1)
      .sort((a, b) => a.length - b.length);
    if (dead || !group) return 0;
    return group.reduce(
      (sum, gem) => sum + 1 + after(left.filter((c) => !clash(c, gem))),
      0,
    );
  };
  return after(spotsOf(d));
}

/** The largest board of an easy level. */
const EASY_N = 5;

/** Whether the board is small and crossing out alone places every gem. */
export function direct(data: unknown): boolean {
  if (levelProblem(data) !== undefined) return false;
  const d = data as GemsData;
  return d.n <= EASY_N && crossOut(d).left === d.n;
}
