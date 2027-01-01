import {
  type Board,
  edgesOf,
  type FenceData,
  type FenceEdges,
  levelProblem,
  parseRows,
  problemOf,
} from "./fence-sim.ts";

// The fence solver: a side is a line, empty or unknown. The numbers and the
// dots (two lines or none) settle what they can; a side that would close a
// loop is either the last line of a solution or empty. When that stops, one
// unknown side is tried both ways, at the end of a drawn line if there is one.

/** Looks at a cell or a dot before the search gives up. */
export const BUDGET = 200_000;

const UNKNOWN = -1;
type Result = {
  found: boolean[][];
  spent: boolean;
  /** How often a side was tried both ways. */
  guesses: number;
};

export function search(
  b: Board,
  limit: number,
  budget: number,
  guess = true,
): Result {
  const found: boolean[][] = [];
  const cells = b.clues.length;
  // The cells (first) and dots (after them) that each side belongs to.
  const groups = [...b.around, ...b.at];
  const inGroups: number[][] = b.ends.map(() => []);
  groups.forEach((sides, g) => {
    if (g >= cells || (b.clues[g] ?? -1) >= 0)
      for (const e of sides) inGroups[e]?.push(g);
  });
  let left = budget;
  let guesses = 0;

  /** Settles what the numbers and dots in `queue` force; false: impossible. */
  const settle = (val: number[], queue: number[]): boolean => {
    while (queue.length > 0) {
      if (left-- <= 0) return false;
      const g = queue.pop() as number;
      const sides = groups[g] ?? [];
      let lines = 0;
      let open = 0;
      for (const e of sides) {
        if (val[e] === 1) lines++;
        else if (val[e] === UNKNOWN) open++;
      }
      let to = UNKNOWN;
      if (g < cells) {
        const want = b.clues[g] ?? 0;
        if (lines > want || lines + open < want) return false;
        if (lines === want) to = 0;
        else if (lines + open === want) to = 1;
      } else {
        if (lines > 2 || (lines === 1 && open === 0)) return false;
        if (lines === 2 || (lines === 0 && open === 1)) to = 0;
        else if (lines === 1 && open === 1) to = 1;
      }
      if (open === 0 || to === UNKNOWN) continue;
      for (const e of sides)
        if (val[e] === UNKNOWN) {
          val[e] = to;
          queue.push(...(inGroups[e] ?? []));
        }
    }
    return true;
  };

  /** Keeps `val`'s lines as a solution when they are one. */
  const keep = (val: number[], extra = -1) => {
    const on = val.map((v, e) => v === 1 || e === extra);
    if (!problemOf(b, on)) found.push(on);
  };

  /** For each drawn line's end, its other end; and how many lines the ends
   * lead over (fewer than all of them: a closed loop is in the way). */
  const paths = (val: number[]) => {
    const other = new Map<number, number>();
    let seen = 0;
    b.at.forEach((sides, start) => {
      const lines = sides.filter((e) => val[e] === 1);
      if (lines.length !== 1 || other.has(start)) return;
      let side = lines[0] as number;
      let dot = start;
      for (;;) {
        seen++;
        const [p, q] = b.ends[side] ?? [0, 0];
        dot = p === dot ? q : p;
        const next = (b.at[dot] ?? []).find((e) => e !== side && val[e] === 1);
        if (next === undefined) break;
        side = next;
      }
      other.set(start, dot);
      other.set(dot, start);
    });
    return { other, seen };
  };

  const walk = (val: number[], queue: number[]) => {
    let other: Map<number, number>;
    for (;;) {
      if (!settle(val, queue)) return;
      left -= cells;
      if (left <= 0) return;
      const now = paths(val);
      other = now.other;
      if (now.seen < val.filter((v) => v === 1).length) {
        keep(val); // a closed loop: the end, right or wrong
        return;
      }
      // A side between the two ends of one line closes it: that is a
      // solution or nothing, so either way it is empty from here on.
      b.ends.forEach(([p, q], e) => {
        if (val[e] !== UNKNOWN || other.get(p) !== q) return;
        keep(val, e);
        val[e] = 0;
        queue.push(...(inGroups[e] ?? []));
      });
      if (found.length >= limit) return;
      if (queue.length === 0) break;
    }
    if (!guess) return;
    const open = (sides: readonly number[] | undefined) =>
      sides?.find((e) => val[e] === UNKNOWN);
    let side: number | undefined;
    for (const dot of other.keys()) {
      side = open(b.at[dot]);
      if (side !== undefined) break;
    }
    for (let want = 3; want > 0 && side === undefined; want--)
      for (let i = 0; i < cells && side === undefined; i++)
        if (b.clues[i] === want) side = open(b.around[i]);
    side ??= val.indexOf(UNKNOWN);
    if (side < 0) return;
    guesses++;
    for (const v of [1, 0]) {
      const next = val.slice();
      next[side] = v;
      walk(next, [...(inGroups[side] ?? [])]);
      if (found.length >= limit || left <= 0) return;
    }
  };

  walk(
    b.ends.map(() => UNKNOWN),
    groups.flatMap((_, g) => (g >= cells || (b.clues[g] ?? -1) >= 0 ? g : [])),
  );
  return { found, spent: left <= 0, guesses };
}

/** The solved lines, or null when there are none or the search gives up. */
export function solve(data: unknown, budget = BUDGET): FenceEdges | null {
  if (levelProblem(data)) return null;
  const board = parseRows((data as FenceData).rows) as Board;
  const [on] = search(board, 1, budget).found;
  return on ? edgesOf(board, on) : null;
}

export function unique(
  data: unknown,
  budget = BUDGET,
): "unique" | "none" | "multiple" | "unknown" {
  if (levelProblem(data)) return "none";
  const board = parseRows((data as FenceData).rows) as Board;
  const { found, spent } = search(board, 2, budget);
  if (found.length > 1) return "multiple";
  if (spent) return "unknown";
  return found.length === 1 ? "unique" : "none";
}

/**
 * Whether a level can be solved without trying anything out: each line and
 * each empty side follows from one number, one dot, or not closing the loop
 * too early.
 */
export function direct(data: unknown): boolean {
  if (levelProblem(data)) return false;
  const board = parseRows((data as FenceData).rows) as Board;
  return search(board, 1, BUDGET, false).found.length === 1;
}
