import {
  type Block,
  blocksOf,
  fits,
  levelProblem,
  type PyramidData,
  type Row,
  totalOf,
} from "./pyramid-sim.ts";

// The search for rows that give every target. It needs no budget: for each
// target one order per set of three blocks is enough, so there are at most
// 120 sets for the first, 35 for the next and 4 for the last.

/** Blocks as bits. */
const bits = (row: Row) =>
  row.reduce<number>((m, i) => (i === null ? m : m | (1 << i)), 0);

/** One row per set of blocks that gives `target` and keeps what already lies
 * in `row`; `taken` are the blocks of the other rows, as bits. */
export function rowsFor(
  blocks: readonly Block[],
  target: number,
  row: Row = [null, null, null],
  taken = 0,
): number[][] {
  const found = new Map<number, number[]>();
  const all = [...blocks.keys()].filter((i) => !(taken & (1 << i)));
  const at = (place: number) => {
    const own = row[place] ?? null;
    return own === null ? all.filter((i) => fits(blocks[i], place)) : [own];
  };
  for (const a of at(0))
    for (const b of at(1))
      for (const c of at(2)) {
        if (a === b || a === c || b === c) continue;
        const next = [a, b, c];
        const key = bits(next);
        if (!found.has(key) && totalOf(blocks, next) === target)
          found.set(key, next);
      }
  return [...found.values()];
}

/** All rows filled so that each gives its target, with the blocks that lie
 * there kept where they are, or null when that can't be. A block that lies
 * first in a row must be a `+` one (see `fits`). */
export function complete(
  d: PyramidData,
  rows: readonly Row[],
): number[][] | null {
  const blocks = blocksOf(d);
  const lying = rows.map(bits);
  const ways = d.targets.map((target, r) =>
    rowsFor(
      blocks,
      target,
      rows[r],
      lying.reduce((m, own, k) => (k === r ? m : m | own), 0),
    ),
  );
  const out: number[][] = [];
  const search = (r: number, taken: number): boolean => {
    if (r === ways.length) return true;
    for (const row of ways[r] ?? []) {
      const own = bits(row);
      if (taken & own) continue;
      out[r] = row;
      if (search(r + 1, taken | own)) return true;
    }
    return false;
  };
  return search(0, 0) ? out : null;
}

/** Whether a level needs no more than adding up a few numbers: a small
 * pyramid, one target, and an answer without `x`. */
export function direct(data: unknown): boolean {
  if (levelProblem(data)) return false;
  const d = data as PyramidData;
  const [target, ...others] = d.targets;
  if (d.blocks.length > 6 || target === undefined || others.length > 0)
    return false;
  const blocks = blocksOf(d);
  return rowsFor(blocks, target).some((row) =>
    row.every((i) => blocks[i]?.op !== "x"),
  );
}
