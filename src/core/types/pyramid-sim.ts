import type { VerifyResult } from "./common.ts";

// The pyramid's rules without zod (Number Pyramid), for `pyramid.ts` (after its
// schema parse), the search in `pyramid-solve.ts` and the client's view, whose
// lazy chunk must not carry zod: a block, the value of a row and the check.
//
// A level is a pyramid of blocks, `+3`, `-1` or `x2`, listed from the top row
// down, and one to three targets. Each target takes a row of three blocks that
// gives it, `x` before `+` and `-` as at school: +2 +3 x4 is 14. A row begins
// with a `+` block. A block is used once on the whole board, and blocks may be
// left over.

/** Blocks of a pyramid of 3 or 4 rows. */
export const SIZES: readonly number[] = [6, 10];
export const MAX_BLOCKS = 10;
export const MAX_TARGETS = 3;
export const MAX_TARGET = 99;
/** Blocks in a row. */
export const PLACES = 3;

/** A level's `data` once it has passed `pyramid.ts`'s schema. */
export type PyramidData = { blocks: string[]; targets: number[] };
export type Block = { op: "+" | "-" | "x"; n: number };
/** The blocks of a target's three places, by index; null = still free. */
export type Row = readonly (number | null)[];

const BLOCK = /^[+x-][1-9]$/;

/** The blocks of a valid level (see `levelProblem`). */
export const blocksOf = (d: PyramidData): Block[] =>
  d.blocks.map((b) => ({ op: b[0] as Block["op"], n: Number(b[1]) }));

/** Whether a block may lie in a place: only a `+` one begins a row. */
export const fits = (block: Block | undefined, place: number): boolean =>
  block !== undefined && (place > 0 || block.op === "+");

/** What the blocks of a row give, in order, `x` first; null while its first
 * place is free. Free places after it are passed over. */
export function totalOf(blocks: readonly Block[], row: Row): number | null {
  if (row[0] === null || row[0] === undefined) return null;
  let sum = 0;
  // The product at the end of what was read, which an `x` still changes
  let last = 0;
  for (const i of row) {
    const b = i === null ? undefined : blocks[i];
    if (!b) continue;
    if (b.op === "x") last *= b.n;
    else {
      sum += last;
      last = b.op === "+" ? b.n : -b.n;
    }
  }
  return sum + last;
}

/**
 * Why `data` is not a playable level, or null when it is. Whether its targets
 * can be made takes a search, which is not run at verify. Never throws.
 */
export function levelProblem(data: unknown): string | null {
  if (typeof data !== "object" || data === null || Array.isArray(data))
    return "not-an-object";
  const { blocks, targets } = data as Record<string, unknown>;
  if (!Array.isArray(blocks) || !SIZES.includes(blocks.length))
    return "block-count";
  if (!blocks.every((b) => typeof b === "string" && BLOCK.test(b)))
    return "bad-block";
  if (
    !Array.isArray(targets) ||
    targets.length < 1 ||
    targets.length > MAX_TARGETS ||
    targets.length * PLACES > blocks.length
  )
    return "target-count";
  if (!targets.every((n) => Number.isInteger(n) && n >= 1 && n <= MAX_TARGET))
    return "bad-target";
  return null;
}

/** Whether every row gives its target. The first fault wins. */
export function check(d: PyramidData, rows: readonly Row[]): VerifyResult {
  const blocks = blocksOf(d);
  if (rows.length !== d.targets.length)
    return { ok: false, reason: "row-count" };
  const used = new Set<number>();
  for (const row of rows) {
    if (row.length !== PLACES) return { ok: false, reason: "row-size" };
    for (const [place, i] of row.entries()) {
      if (i === null || !blocks[i]) return { ok: false, reason: "no-block" };
      if (used.has(i)) return { ok: false, reason: "block-twice" };
      if (!fits(blocks[i], place)) return { ok: false, reason: "first-block" };
      used.add(i);
    }
  }
  return rows.every((row, i) => totalOf(blocks, row) === d.targets[i])
    ? { ok: true }
    : { ok: false, reason: "wrong-value" };
}
