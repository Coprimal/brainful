import {
  type BlocksData,
  type Clue,
  check,
  type Rect,
} from "../../../core/types/blocks-sim.ts";
import { solve } from "../../../core/types/blocks-solve.ts";

// The pure part of the blocks board: rectangles from two corners, placing
// (a new block replaces the ones it overlaps, so the board never holds an
// overlap) and removing blocks, each block's broken rule, the full-cover
// test, the tints and the next hint. A block is a core Rect plus its tint
// (1..9, --board-region-<tint>), chosen once when it is placed so removing
// another never recolors it. No DOM, no i18n.

export type Cell = { x: number; y: number };
export type Block = Rect & { tint: number };
/** What a block breaks, one reason each: a missing or second number first. */
export type Reason = "no-clue" | "two-clues" | "area";

/** Tints of the region palette (--board-region-1..9). */
export const TINTS = 9;

/** The rectangle with corners a and b (any two opposite cells). */
export function rectOf(a: Cell, b: Cell): Rect {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    w: Math.abs(a.x - b.x) + 1,
    h: Math.abs(a.y - b.y) + 1,
  };
}

/** Whether cell (x, y) lies in r. */
export function inRect(r: Rect, x: number, y: number): boolean {
  return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
}

/** Whether two rectangles share a cell. */
export function overlaps(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
  );
}

/** Whether two rectangles share an edge (touch side by side, no overlap). */
function touches(a: Rect, b: Rect): boolean {
  const xs = a.x < b.x + b.w && b.x < a.x + a.w;
  const ys = a.y < b.y + b.h && b.y < a.y + a.h;
  const side = a.x + a.w === b.x || b.x + b.w === a.x;
  const end = a.y + a.h === b.y || b.y + b.h === a.y;
  return (ys && side) || (xs && end);
}

/** Whether two rectangles are the same cells. */
export const sameRect = (a: Rect, b: Rect) =>
  a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;

/** The plain rectangle of a block: the submission's shape (strict). */
export const bare = ({ x, y, w, h }: Rect): Rect => ({ x, y, w, h });

/**
 * A tint for r that no block it touches has (besides the ones r replaces),
 * starting from a hue picked by its place so the board varies; the start
 * hue when all nine are taken.
 */
export function pickTint(blocks: readonly Block[], r: Rect): number {
  const start = (r.x * 4 + r.y * 7 + r.w + r.h) % TINTS;
  const taken = new Set(
    blocks.filter((b) => !overlaps(b, r) && touches(b, r)).map((b) => b.tint),
  );
  for (let i = 0; i < TINTS; i++) {
    const t = ((start + i) % TINTS) + 1;
    if (!taken.has(t)) return t;
  }
  return start + 1;
}

/** The blocks with r placed: the blocks it overlaps go. */
export function place(blocks: readonly Block[], r: Rect): Block[] {
  const tint = pickTint(blocks, r);
  return [...blocks.filter((b) => !overlaps(b, r)), { ...bare(r), tint }];
}

/** The block covering cell (x, y), if any. */
export function blockAt(
  blocks: readonly Block[],
  x: number,
  y: number,
): Block | undefined {
  return blocks.find((b) => inRect(b, x, y));
}

/** The blocks without the one covering (x, y); the same list when none does. */
export function removeAt(
  blocks: readonly Block[],
  x: number,
  y: number,
): readonly Block[] {
  const hit = blockAt(blocks, x, y);
  return hit ? blocks.filter((b) => b !== hit) : blocks;
}

/** The clues inside r. */
export function cluesIn(clues: readonly Clue[], r: Rect): Clue[] {
  return clues.filter((c) => inRect(r, c.x, c.y));
}

/** The rule r breaks, or null: no number, two or more, or the wrong size. */
export function reasonOf(clues: readonly Clue[], r: Rect): Reason | null {
  const inside = cluesIn(clues, r);
  if (inside.length === 0) return "no-clue";
  if (inside.length > 1) return "two-clues";
  return inside[0]?.n === r.w * r.h ? null : "area";
}

/** Each block's broken rule (or null), in the order of the blocks. */
export function reasons(
  data: { clues: readonly Clue[] },
  blocks: readonly Rect[],
): (Reason | null)[] {
  return blocks.map((b) => reasonOf(data.clues, b));
}

/** Whether the blocks cover every cell of the board once. */
export function covers(
  data: Pick<BlocksData, "w" | "h">,
  blocks: readonly Rect[],
): boolean {
  const seen = new Uint8Array(data.w * data.h);
  for (const b of blocks)
    for (let y = b.y; y < b.y + b.h; y++)
      for (let x = b.x; x < b.x + b.w; x++) {
        if (x < 0 || y < 0 || x >= data.w || y >= data.h) return false;
        if (seen[y * data.w + x]) return false;
        seen[y * data.w + x] = 1;
      }
  return seen.every((v) => v === 1);
}

/** Full cover and no block breaks a rule: time to hand it to the verifier. */
export function complete(data: BlocksData, blocks: readonly Rect[]): boolean {
  return covers(data, blocks) && reasons(data, blocks).every((r) => r === null);
}

/** The blocks as the submission's rects, in reading order. */
export function rectsOf(blocks: readonly Rect[]): Rect[] {
  return blocks.map(bare).sort((a, b) => a.y - b.y || a.x - b.x);
}

/** Region id per cell, [y][x], for Grid's tinted regions: 0 off any block,
 * else unique per block and equal to its tint modulo 9 (so each block gets a
 * border and its own hue). */
export function regionMap(
  data: Pick<BlocksData, "w" | "h">,
  blocks: readonly Block[],
): number[][] {
  const map = Array.from({ length: data.h }, () =>
    new Array<number>(data.w).fill(0),
  );
  blocks.forEach((b, i) => {
    for (let y = b.y; y < b.y + b.h; y++)
      for (let x = b.x; x < b.x + b.w; x++) {
        const row = map[y];
        if (row && x < data.w) row[x] = b.tint + TINTS * i;
      }
  });
  return map;
}

/** A submission's rects as tinted blocks, only when the core rules accept
 * them; else no blocks. */
export function reviewBlocks(data: BlocksData, submission: unknown): Block[] {
  const rects = (submission as { rects?: unknown } | null)?.rects;
  if (!check(data, rects).ok) return [];
  return rectsOf(rects as Rect[]).reduce<Block[]>((bs, r) => place(bs, r), []);
}

// One solve per level data object (the hint button may be pressed many times).
const solutions = new WeakMap<BlocksData, Rect[] | null>();
function solution(data: BlocksData): Rect[] | undefined {
  if (!solutions.has(data)) solutions.set(data, solve(data));
  return solutions.get(data) ?? undefined;
}

export type Hint = { kind: "remove" | "place"; rect: Rect };

/**
 * One hint: the first placed block that is not in the solution goes; with
 * none wrong, the first solution block (reading order) not on the board is
 * placed. Null when solved or unsolvable.
 */
export function nextHint(
  data: BlocksData,
  blocks: readonly Rect[],
): Hint | null {
  const sol = solution(data);
  if (!sol) return null;
  const wrong = blocks.find((b) => !sol.some((s) => sameRect(s, b)));
  if (wrong) return { kind: "remove", rect: bare(wrong) };
  const missing = sol.find((s) => !blocks.some((b) => sameRect(s, b)));
  return missing ? { kind: "place", rect: bare(missing) } : null;
}
