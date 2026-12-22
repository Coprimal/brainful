import type { VerifyResult } from "./common.ts";

// The pipes rules without zod: a tile's open sides and their turns, the
// level guard, the water's flow and the check, shared by `pipes.ts` and the
// client's lazy view.
//
// A level is `rows` of hex digits, one tile each: the sum of its open sides,
// up 1, right 2, down 4, left 8. Two neighbours join when both open to the
// shared side; an open side that meets a closed one or the border leaks.
// Water runs from the `source` tile through the joints. Solved: every tile
// has water and nothing leaks.

export const MIN_SIZE = 3;
export const MAX_SIZE = 9;

export type PipesData = {
  rows: string[];
  source: { x: number; y: number };
};

/** Side k is bit `1 << k` of a tile: up, right, down, left. */
export const SIDES = [0, 1, 2, 3] as const;
const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];

/** `tile` turned `n` quarters clockwise. */
export function turned(tile: number, n: number): number {
  const r = ((n % 4) + 4) % 4;
  return ((tile << r) | (tile >> (4 - r))) & 15;
}

/** A board of tiles, row-major. */
export type Board = { w: number; h: number; tiles: number[] };

/** `rows` as a board; null unless they are equal rows of tiles 1 to f. */
export function parseRows(rows: unknown): Board | null {
  if (!Array.isArray(rows)) return null;
  const h = rows.length;
  const w = typeof rows[0] === "string" ? rows[0].length : 0;
  if (h < MIN_SIZE || h > MAX_SIZE || w < MIN_SIZE || w > MAX_SIZE) return null;
  const good = (r: unknown) =>
    typeof r === "string" && r.length === w && /^[1-9a-f]+$/.test(r);
  if (!rows.every(good)) return null;
  const tiles = [...rows.join("")].map((c) => Number.parseInt(c, 16));
  return { w, h, tiles };
}

/** Tiles as text rows, the way `parseRows` reads them. */
export const rowsOf = (w: number, tiles: readonly number[]): string[] =>
  Array.from({ length: tiles.length / w }, (_, y) =>
    tiles
      .slice(y * w, (y + 1) * w)
      .map((t) => t.toString(16))
      .join(""),
  );

/** The cell beside cell i on side k; -1 off the board. */
export function beside(w: number, h: number, i: number, k: number): number {
  const x = (i % w) + (DX[k] ?? 0);
  const y = Math.floor(i / w) + (DY[k] ?? 0);
  return x < 0 || y < 0 || x >= w || y >= h ? -1 : y * w + x;
}

/** Whether tile i opens to side k with nothing open to meet it. */
export function leaksAt({ w, h, tiles }: Board, i: number, k: number): boolean {
  if (!((tiles[i] ?? 0) & (1 << k))) return false;
  const n = beside(w, h, i, k);
  return n < 0 || !((tiles[n] ?? 0) & (1 << ((k + 2) % 4)));
}

/** Each tile's distance from the source by water; -1 where none comes. */
export function flow(board: Board, source: number): number[] {
  const { w, h, tiles } = board;
  const depth = tiles.map(() => -1);
  depth[source] = 0;
  const queue = [source];
  for (const i of queue)
    for (const k of SIDES) {
      if (!((tiles[i] ?? 0) & (1 << k)) || leaksAt(board, i, k)) continue;
      const n = beside(w, h, i, k);
      if (depth[n] !== -1) continue;
      depth[n] = (depth[i] ?? 0) + 1;
      queue.push(n);
    }
  return depth;
}

/** Whether nothing leaks, and then whether every tile has water. */
function problemOf(board: Board, source: number): string | undefined {
  if (board.tiles.some((_, i) => SIDES.some((k) => leaksAt(board, i, k))))
    return "leak";
  return flow(board, source).includes(-1) ? "dry" : undefined;
}

export const sourceOf = (d: PipesData): number =>
  d.source.y * (d.rows[0]?.length ?? 0) + d.source.x;

/** Why `data` is not a level, or undefined when it is. Never throws. */
export function levelProblem(data: unknown): string | undefined {
  if (typeof data !== "object" || data === null) return "not an object";
  const { rows, source } = data as Record<string, unknown>;
  const board = parseRows(rows);
  if (!board)
    return `rows must be ${MIN_SIZE} to ${MAX_SIZE} equal rows of tiles 1 to f`;
  if (typeof source !== "object" || source === null) return "source is missing";
  const { x, y } = source as Record<string, unknown>;
  const on = (v: unknown, n: number) =>
    typeof v === "number" && Number.isInteger(v) && v >= 0 && v < n;
  if (!on(x, board.w) || !on(y, board.h)) return "source is off the board";
  if (!problemOf(board, sourceOf(data as PipesData))) return "already solved";
  return undefined;
}

/** `rows`: the level's own tiles, each turned; no leak and all with water. */
export function check(data: PipesData, rows: unknown): VerifyResult {
  const start = parseRows(data.rows);
  const board = parseRows(rows);
  if (!start || !board || board.w !== start.w || board.h !== start.h)
    return { ok: false, reason: "invalid-submission" };
  const same = board.tiles.every((t, i) =>
    SIDES.some((n) => turned(start.tiles[i] ?? 0, n) === t),
  );
  if (!same) return { ok: false, reason: "tiles-changed" };
  const reason = problemOf(board, sourceOf(data));
  return reason ? { ok: false, reason } : { ok: true };
}
