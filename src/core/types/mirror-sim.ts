import {
  type Cell,
  cellsAt,
  cellsOf,
  connected,
  cover,
  type PieceSet,
  type Placed,
  pieceProblem,
} from "../pieces.ts";
import type { VerifyResult } from "./common.ts";

// The mirror rules without zod (Symmetry): the level guard, the mirror lines
// of a shape and the check, for `mirror.ts` (after its schema parse) and the
// client view, whose lazy chunk must not carry zod.
//
// A level is an empty board of `w` by `h` cells and 2 to 4 pieces (pictures,
// see pieces.ts). All of them have to lie on it as one shape, joined along
// edges, that has a mirror line: upright, level or diagonal; one is enough.
// Pieces turn by quarters and are never mirrored themselves.

export const MIN_SIDE = 4;
export const MAX_SIDE = 8;
export const MIN_PIECES = 2;
export const MAX_PIECES = 4;

export type MirrorData = { w: number; h: number; pieces: string[][] };

/** The board as a picture to lay the pieces on. */
export const boardOf = (d: MirrorData): PieceSet => ({
  rows: Array.from({ length: d.h }, () => "#".repeat(d.w)),
  pieces: d.pieces,
});

/** Upright, level, and the two diagonals: `\` falls, `/` rises. */
export type Line = "|" | "-" | "\\" | "/";

export type Box = { x: number; y: number; w: number; h: number };
export function boxOf(cells: readonly Cell[]): Box {
  const xs = cells.map(([x]) => x);
  const ys = cells.map(([, y]) => y);
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, w: Math.max(...xs) - x + 1, h: Math.max(...ys) - y + 1 };
}

/** The mirror lines of a shape. Each goes through the middle of its box. */
export function linesOf(cells: readonly Cell[]): Line[] {
  if (cells.length === 0) return [];
  const { x: x0, y: y0, w, h } = boxOf(cells);
  const has = new Set(cells.map(([x, y]) => (y - y0) * w + x - x0));
  const holds = (image: (x: number, y: number) => number) =>
    cells.every(([x, y]) => has.has(image(x - x0, y - y0)));
  const out: Line[] = [];
  if (holds((x, y) => y * w + w - 1 - x)) out.push("|");
  if (holds((x, y) => (h - 1 - y) * w + x)) out.push("-");
  if (w === h) {
    if (holds((x, y) => x * w + y)) out.push("\\");
    if (holds((x, y) => (w - 1 - x) * w + w - 1 - y)) out.push("/");
  }
  return out;
}

/** The cells of all placed pieces. */
export const shapeOf = (
  d: Pick<MirrorData, "pieces">,
  place: readonly (Placed | null)[],
): Cell[] => place.flatMap((p, k) => (p ? cellsAt(d.pieces[k] ?? [], p) : []));

const isSide = (v: unknown): v is number =>
  Number.isInteger(v) && (v as number) >= MIN_SIDE && (v as number) <= MAX_SIDE;

/** Why `data` is not a playable level, or null. Cheap; never throws. That a
 * mirror line can be had is proven by `pnpm levels:check`. */
export function levelProblem(data: unknown): string | null {
  if (typeof data !== "object" || data === null) return "not-an-object";
  const { w, h, pieces } = data as Record<string, unknown>;
  if (!isSide(w) || !isSide(h)) return "bad-board";
  if (
    !Array.isArray(pieces) ||
    pieces.length < MIN_PIECES ||
    pieces.length > MAX_PIECES
  )
    return "piece-count";
  let area = 0;
  for (const piece of pieces) {
    const problem = pieceProblem(piece);
    if (problem) return problem;
    area += cellsOf(piece).length;
  }
  return area <= w * h ? null : "area";
}

/** `verify` after parsing. */
export function check(d: MirrorData, place: readonly Placed[]): VerifyResult {
  // A review's board comes unparsed: a gap is no piece.
  if (place.length !== d.pieces.length || place.some((p) => !p))
    return { ok: false, reason: "piece-count" };
  const r = cover(boardOf(d), place);
  if (!("on" in r)) return { ok: false, reason: r.reason };
  const cells = shapeOf(d, place);
  if (!connected(cells)) return { ok: false, reason: "apart" };
  return linesOf(cells).length > 0
    ? { ok: true }
    : { ok: false, reason: "no-line" };
}
