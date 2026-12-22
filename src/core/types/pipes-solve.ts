import {
  beside,
  levelProblem,
  type PipesData,
  parseRows,
  rowsOf,
  SIDES,
  sourceOf,
  turned,
} from "./pipes-sim.ts";

// The pipes solver: each tile keeps the list of turns that still fit its
// neighbours; a side that is open (or closed) in all of them settles the
// neighbour's side. When that stops, the tile with the fewest turns left is
// tried each way. A board where some tile can no longer get water is dropped
// at once. Turns are compared by their open sides, so a cross counts once.

/** Tile looks before the search gives up. */
export const BUDGET = 200_000;

type Result = { found: number[][]; spent: boolean };

function search(data: PipesData, limit: number, budget: number): Result {
  const found: number[][] = [];
  const board = parseRows(data.rows);
  if (!board) return { found, spent: false };
  const { w, h, tiles } = board;
  const source = sourceOf(data);
  const near = tiles.map((_, i) => SIDES.map((k) => beside(w, h, i, k)));
  let left = budget;

  /** Drops the turns that can't fit, from the cells in `queue` on. */
  const settle = (can: number[][], queue: number[]): boolean => {
    while (queue.length > 0) {
      if (left-- <= 0) return false;
      const i = queue.pop() as number;
      const own = can[i] as number[];
      const all = own.reduce((a, t) => a & t, 15);
      const any = own.reduce((a, t) => a | t, 0);
      for (const k of SIDES) {
        const n = near[i]?.[k] ?? -1;
        if (n < 0) continue;
        const bit = 1 << ((k + 2) % 4);
        const open = (all & (1 << k)) !== 0;
        if (!open && any & (1 << k)) continue;
        const was = can[n] as number[];
        const now = was.filter((t) => ((t & bit) !== 0) === open);
        if (now.length === was.length) continue;
        if (now.length === 0) return false;
        can[n] = now;
        queue.push(n);
      }
    }
    return true;
  };

  /** Whether water could still come to every tile. */
  const reaches = (can: number[][]): boolean => {
    const any = can.map((own) => own.reduce((a, t) => a | t, 0));
    const seen = new Set([source]);
    for (const i of seen)
      for (const k of SIDES) {
        const n = near[i]?.[k] ?? -1;
        if (n < 0 || !((any[i] ?? 0) & (1 << k))) continue;
        if ((any[n] ?? 0) & (1 << ((k + 2) % 4))) seen.add(n);
      }
    return seen.size === tiles.length;
  };

  const walk = (can: number[][], queue: number[]) => {
    if (!settle(can, queue)) return;
    left -= tiles.length;
    if (left <= 0 || !reaches(can)) return;
    let at = -1;
    can.forEach((own, i) => {
      const best = can[at]?.length ?? 5;
      if (own.length > 1 && own.length < best) at = i;
    });
    if (at < 0) {
      found.push(can.map((own) => own[0] as number));
      return;
    }
    for (const t of can[at] as number[]) {
      const next = can.slice();
      next[at] = [t];
      walk(next, [at]);
      if (found.length >= limit || left <= 0) return;
    }
  };

  // Every turn of each tile that keeps its ends off the border.
  const start = tiles.map((tile, i) =>
    [...new Set(SIDES.map((n) => turned(tile, n)))].filter((t) =>
      SIDES.every((k) => (near[i]?.[k] ?? -1) >= 0 || !(t & (1 << k))),
    ),
  );
  if (start.every((own) => own.length > 0))
    walk(
      start,
      tiles.map((_, i) => i),
    );
  return { found, spent: left <= 0 };
}

/** The solved rows, or null when there are none or the search gives up. */
export function solve(data: unknown, budget = BUDGET): string[] | null {
  if (levelProblem(data)) return null;
  const d = data as PipesData;
  const [tiles] = search(d, 1, budget).found;
  return tiles ? rowsOf(d.rows[0]?.length ?? 1, tiles) : null;
}

export function unique(
  data: unknown,
  budget = BUDGET,
): "unique" | "none" | "multiple" | "unknown" {
  if (levelProblem(data)) return "none";
  const { found, spent } = search(data as PipesData, 2, budget);
  if (found.length > 1) return "multiple";
  if (spent) return "unknown";
  return found.length === 1 ? "unique" : "none";
}
