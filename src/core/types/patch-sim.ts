import type { VerifyResult } from "./common.ts";

// The patch rules without zod (Shapes): the level guard, a piece's turns, the
// replay of a placement and the check, for both `patch.ts` (after its schema
// parse) and the client view, whose lazy chunk must not carry zod.
//
// A level is an outline (`rows`: `#` to fill, `.` outside) and its pieces, in
// the same picture form. A placement turns a piece `rot` quarters clockwise
// and puts the top left corner of its box on cell (x, y). Together the pieces
// cover every `#` once and nothing else; no piece is ever mirrored.

/** The outline's most columns and rows. */
export const MAX_SIDE = 8;
/** One digit key each. */
export const MAX_PIECES = 9;
/** A piece's most columns and rows, and its most cells. */
export const MAX_PIECE_SIDE = 4;
export const MAX_CELLS = 8;

export type PatchData = { rows: string[]; pieces: string[][] };
export type Placed = { rot: number; x: number; y: number };
/** Cells as [x, y]. */
export type Cell = readonly [number, number];

/** The `#` cells of a picture, row by row. */
export const cellsOf = (rows: readonly string[]): Cell[] =>
  rows.flatMap((row, y) =>
    [...row].flatMap((c, x) => (c === "#" ? [[x, y] as const] : [])),
  );

/** A picture turned `rot` quarters clockwise. */
export function turned(rows: readonly string[], rot: number): string[] {
  let out = [...rows];
  for (let r = 0; r < rot; r++) {
    const from = out;
    out = Array.from({ length: from[0]?.length ?? 0 }, (_, x) =>
      from
        .map((row) => row[x])
        .reverse()
        .join(""),
    );
  }
  return out;
}

/** The outline cells a piece covers at `p`. */
export const cellsAt = (piece: readonly string[], p: Placed): Cell[] =>
  cellsOf(turned(piece, p.rot)).map(([x, y]) => [x + p.x, y + p.y] as const);

/** Whether the cells hang together, side by side. */
function connected(cells: readonly Cell[]): boolean {
  const left = new Set(cells.map(String));
  const todo = cells.slice(0, 1);
  left.delete(String(todo[0]));
  for (const [x, y] of todo)
    for (const c of [
      [x + 1, y],
      [x - 1, y],
      [x, y + 1],
      [x, y - 1],
    ] as const)
      if (left.delete(String(c))) todo.push(c);
  return left.size === 0;
}

/** Whether `v` is a picture of at most `side` cells a side, all rows alike. */
const isPicture = (v: unknown, side: number): v is string[] =>
  Array.isArray(v) &&
  v.length >= 1 &&
  v.length <= side &&
  v.every(
    (r) =>
      typeof r === "string" &&
      r.length >= 1 &&
      r.length <= side &&
      r.length === v[0].length &&
      /^[#.]+$/.test(r),
  );

/** Whether the picture has no empty row or column at its edges. */
const isTight = (rows: readonly string[]): boolean =>
  [0, 1, 2, 3].every((k) => turned(rows, k)[0]?.includes("#"));

/** Why `data` is not a playable level, or null. Cheap; never throws. That the
 * pieces do fill the outline is proven by `pnpm levels:check`. */
export function levelProblem(data: unknown): string | null {
  if (typeof data !== "object" || data === null) return "not-an-object";
  const { rows, pieces } = data as { rows?: unknown; pieces?: unknown };
  if (!isPicture(rows, MAX_SIDE)) return "bad-outline";
  if (!isTight(rows)) return "loose-outline";
  if (!Array.isArray(pieces) || pieces.length < 2 || pieces.length > MAX_PIECES)
    return "piece-count";
  let area = 0;
  for (const piece of pieces) {
    if (!isPicture(piece, MAX_PIECE_SIDE)) return "bad-piece";
    if (!isTight(piece)) return "loose-piece";
    const cells = cellsOf(piece);
    if (cells.length > MAX_CELLS) return "piece-size";
    if (!connected(cells)) return "broken-piece";
    area += cells.length;
  }
  return area === cellsOf(rows).length ? null : "area";
}

/**
 * Which piece lies on each outline cell ("x,y"), or why the places are none:
 * a cell outside the outline, or one that two pieces share. A piece that is
 * not placed yet is null.
 */
export function cover(
  d: PatchData,
  place: readonly (Placed | null)[],
): { on: Map<string, number> } | { reason: "outside" | "overlap" } {
  const on = new Map<string, number>();
  for (const [k, p] of place.entries()) {
    if (!p) continue;
    for (const [x, y] of cellsAt(d.pieces[k] ?? [], p)) {
      if (d.rows[y]?.[x] !== "#") return { reason: "outside" };
      if (on.has(`${x},${y}`)) return { reason: "overlap" };
      on.set(`${x},${y}`, k);
    }
  }
  return { on };
}

/** `verify` after parsing: every piece in place, so the outline is full. */
export function check(d: PatchData, place: readonly Placed[]): VerifyResult {
  // A review's board comes unparsed: a gap is no piece.
  if (place.length !== d.pieces.length || place.some((p) => !p))
    return { ok: false, reason: "piece-count" };
  const r = cover(d, place);
  return "on" in r ? { ok: true } : { ok: false, reason: r.reason };
}
