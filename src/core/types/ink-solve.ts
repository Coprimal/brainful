import {
  type Drop,
  type Paper,
  parsePaper,
  problemOf,
  spread,
} from "./ink-sim.ts";

// The solver of Days Ago. Some drop must cover the first inked cell that is
// still pale, so only the few drops that reach it are tried. When all ink is
// covered and drops are left, they may lie anywhere inside it.

/** Most steps: one for each set of drops looked at. */
export const BUDGET = 2_000_000;

/** A drop that stays inside the ink, and the cells it covers. */
type Fit = Drop & { spot: number[] };

/** All drops that stay inside the ink, one for each cell and age. */
function fits(paper: Paper): Fit[] {
  const ages = [...new Set(paper.ages)];
  return paper.cells
    .flatMap((c, cell) => (c === "o" ? ages : []).map((age) => ({ cell, age })))
    .map((d) => ({ ...d, spot: spread(paper, d.cell, d.age) }))
    .filter(({ spot }) => spot.every((at) => paper.cells[at] === "o"));
}

/** How many drops of each age there are. */
function tally(ages: readonly number[]): number[] {
  const left: number[] = [];
  for (const age of ages) left[age] = (left[age] ?? 0) + 1;
  return left;
}

const inkOf = ({ cells }: Paper): number[] =>
  cells.flatMap((c, cell) => (c === "o" ? [cell] : []));

/** Up to `limit` different solutions, and the steps it took. */
export function search(
  paper: Paper,
  limit: number,
  budget = BUDGET,
): { found: Drop[][]; steps: number } {
  const ink = inkOf(paper);
  const all = fits(paper);
  const over = paper.cells.map((_, cell) =>
    all.filter(({ spot }) => spot.includes(cell)),
  );
  const left = tally(paper.ages);
  const used = paper.cells.map(() => false);
  /** How many of the drops placed cover each cell. */
  const covers = paper.cells.map(() => 0);
  const drops: Drop[] = [];
  // Different orders lead to the same drops, which count once.
  const found = new Map<string, Drop[]>();
  let steps = 0;

  /** The cells of `ink` before `from` are covered. */
  const go = (from: number): void => {
    steps++;
    let next = from;
    while (next < ink.length && covers[ink[next] as number]) next++;
    if (drops.length === paper.ages.length) {
      if (next < ink.length) return;
      const key = drops.map((d) => `${d.cell}:${d.age}`).sort();
      found.set(key.join(), [...drops]);
      return;
    }
    const ways = next < ink.length ? over[ink[next] as number] : all;
    for (const { cell, age, spot } of ways ?? []) {
      if (found.size >= limit || steps >= budget) return;
      if (used[cell] || !left[age]) continue;
      left[age]--;
      used[cell] = true;
      for (const at of spot) covers[at] = (covers[at] ?? 0) + 1;
      drops.push({ cell, age });
      go(next);
      drops.pop();
      for (const at of spot) covers[at] = (covers[at] ?? 0) - 1;
      used[cell] = false;
      left[age]++;
    }
  };
  go(0);
  return { found: [...found.values()], steps };
}

/** Counts sets of drops, up to 2; a spent budget gives "unknown". */
export function unique(
  data: unknown,
  budget = BUDGET,
): "unique" | "none" | "multiple" | "unknown" {
  const paper = parsePaper(data);
  if (!paper) return "none";
  const { found, steps } = search(paper, 2, budget);
  if (found.length > 1) return "multiple";
  if (steps >= budget) return "unknown";
  return found.length === 1 ? "unique" : "none";
}

/**
 * The drops that plain steps place, in their order. A step is plain when an
 * inked cell is still pale and only one drop left can reach it, so every
 * solution has these drops.
 */
function plain(paper: Paper): Drop[] {
  const drops: Drop[] = [];
  const left = tally(paper.ages);
  let pale = inkOf(paper);
  let open = fits(paper);
  for (;;) {
    const [only] =
      pale
        .map((cell) => open.filter(({ spot }) => spot.includes(cell)))
        .find((ways) => ways.length === 1) ?? [];
    if (!only) return drops;
    const { cell, age, spot } = only;
    drops.push({ cell, age });
    left[age] = (left[age] ?? 0) - 1;
    pale = pale.filter((at) => !spot.includes(at));
    open = open.filter((d) => d.cell !== cell && left[d.age]);
  }
}

/**
 * The solution in the order to find it: the plain steps, then the `left` drops
 * they do not reach, the oldest first as the largest spot tells the most. Null
 * when no solution is known.
 */
export function plainOrder(
  paper: Paper,
): { drops: Drop[]; left: number } | null {
  const [solved] = search(paper, 1).found;
  if (!solved) return null;
  const first = plain(paper);
  const rest = solved
    .filter((d) => !first.some((p) => p.cell === d.cell))
    .sort((a, b) => b.age - a.age || a.cell - b.cell);
  return { drops: [...first, ...rest], left: rest.length };
}

/** Whether plain steps alone place every drop. */
export function direct(data: unknown): boolean {
  const paper = parsePaper(data);
  return paper !== null && problemOf(paper, plain(paper)) === undefined;
}
