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

/** The most rows and columns of an easy board. */
const DIRECT_SIZE = 5;

type Result = { found: number[][]; spent: boolean; calls: number };

/** The board of a level, and for each tile the turns that it starts with. */
function boardOf(data: PipesData) {
  const board = parseRows(data.rows);
  if (!board) return null;
  const { w, h, tiles } = board;
  const source = sourceOf(data);
  const near = tiles.map((_, i) => SIDES.map((k) => beside(w, h, i, k)));
  // Every turn of each tile that keeps its ends off the border.
  const start = tiles.map((tile, i) =>
    [...new Set(SIDES.map((n) => turned(tile, n)))].filter((t) =>
      SIDES.every((k) => (near[i]?.[k] ?? -1) >= 0 || !(t & (1 << k))),
    ),
  );

  /**
   * Drops from `into` the turns of the tiles beside `i` that don't fit the
   * turns of tile `i` in `from`, and notes in `changed` the tiles that lost
   * one; false when a tile has none left.
   */
  const narrow = (
    from: number[][],
    into: number[][],
    i: number,
    changed: number[],
  ): boolean => {
    const own = from[i] as number[];
    const all = own.reduce((a, t) => a & t, 15);
    const any = own.reduce((a, t) => a | t, 0);
    for (const k of SIDES) {
      const n = near[i]?.[k] ?? -1;
      if (n < 0) continue;
      const bit = 1 << ((k + 2) % 4);
      const open = (all & (1 << k)) !== 0;
      if (!open && any & (1 << k)) continue;
      const was = into[n] as number[];
      const now = was.filter((t) => ((t & bit) !== 0) === open);
      if (now.length === was.length) continue;
      if (now.length === 0) return false;
      into[n] = now;
      changed.push(n);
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
  return { tiles, start, narrow, reaches };
}

type Board = NonNullable<ReturnType<typeof boardOf>>;

/** Whether every tile has a turn to start with. */
const open = (start: number[][]) => start.every((own) => own.length > 0);

/** Drops the turns that can't fit, from the cells in `queue` on. */
function settle(
  { narrow }: Board,
  can: number[][],
  queue: number[],
  spend: () => boolean,
): boolean {
  while (queue.length > 0) {
    if (!spend()) return false;
    if (!narrow(can, can, queue.pop() as number, queue)) return false;
  }
  return true;
}

function search(data: PipesData, limit: number, budget: number): Result {
  const found: number[][] = [];
  const board = boardOf(data);
  if (!board) return { found, spent: false, calls: 0 };
  const { tiles, start, reaches } = board;
  let left = budget;
  let calls = 0;
  const spend = () => left-- > 0;

  const walk = (can: number[][], queue: number[]) => {
    calls++;
    if (!settle(board, can, queue, spend)) return;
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

  if (open(start))
    walk(
      start,
      tiles.map((_, i) => i),
    );
  return { found, spent: left <= 0, calls };
}

/** Whether `settle` alone leaves one turn for each tile, and it wins. */
export function direct(data: unknown): boolean {
  if (levelProblem(data)) return false;
  const d = data as PipesData;
  const board = boardOf(d);
  if (!board || !open(board.start)) return false;
  // A larger board takes too long to be easy, even when it settles.
  if (Math.max(d.rows.length, d.rows[0]?.length ?? 0) > DIRECT_SIZE) {
    return false;
  }
  const can = board.start;
  const all = board.tiles.map((_, i) => i);
  return (
    settle(board, can, all, () => true) &&
    can.every((own) => own.length === 1) &&
    board.reaches(can)
  );
}

/**
 * How much work a level with one solution takes: the `rounds` in which each
 * tile narrows its neighbours, all from the turns that the last round left,
 * and the `calls` of the search that proves the solution.
 */
export function work(data: PipesData): { rounds: number; calls: number } {
  let rounds = 0;
  const board = boardOf(data);
  if (board && open(board.start)) {
    let can = board.start;
    for (;;) {
      const next = can.slice();
      const changed: number[] = [];
      const fits = can.every((_, i) => board.narrow(can, next, i, changed));
      if (!fits || changed.length === 0) break;
      can = next;
      rounds++;
    }
  }
  return { rounds, calls: search(data, 2, BUDGET).calls };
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
