// Pieces of grid cells, for the types that lay them on a board: a piece's
// picture, its turns, and which cells a placement covers. No zod, as the
// client views use it too.
//
// A picture has a string per row: `#` a cell, `.` none. A placement turns a
// piece `rot` quarters clockwise and puts the top left corner of its box on
// cell (x, y). No piece is ever mirrored.

/** A piece's most columns and rows, and its most cells. */
export const MAX_PIECE_SIDE = 4;
export const MAX_CELLS = 8;

/** The cells to lie on, as a picture, and the pieces. */
export type PieceSet = { rows: string[]; pieces: string[][] };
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

/** The cells a piece covers at `p`. */
export const cellsAt = (piece: readonly string[], p: Placed): Cell[] =>
  cellsOf(turned(piece, p.rot)).map(([x, y]) => [x + p.x, y + p.y] as const);

/** Whether the cells hang together, side by side. */
export function connected(cells: readonly Cell[]): boolean {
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
export const isPicture = (v: unknown, side: number): v is string[] =>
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
export const isTight = (rows: readonly string[]): boolean =>
  [0, 1, 2, 3].every((k) => turned(rows, k)[0]?.includes("#"));

/** Why a level's piece is none, or null. */
export function pieceProblem(piece: unknown): string | null {
  if (!isPicture(piece, MAX_PIECE_SIDE)) return "bad-piece";
  if (!isTight(piece)) return "loose-piece";
  const cells = cellsOf(piece);
  if (cells.length > MAX_CELLS) return "piece-size";
  return connected(cells) ? null : "broken-piece";
}

/**
 * Which piece lies on each cell ("x,y"), or why the places are none:
 * a cell off the picture, or one that two pieces share. A piece that is
 * not placed yet is null.
 */
export function cover(
  d: PieceSet,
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

export type Turned = {
  rot: number;
  key: string;
  at: Cell;
  cells: readonly Cell[];
};

/** A piece's turns that look different, each with its first cell. */
export function turnsOf(piece: readonly string[]): Turned[] {
  const out: Turned[] = [];
  for (let rot = 0; rot < 4; rot++) {
    const rows = turned(piece, rot);
    const key = rows.join("/");
    if (out.some((o) => o.key === key)) continue;
    const cells = cellsOf(rows);
    out.push({ rot, key, cells, at: cells[0] ?? [0, 0] });
  }
  return out;
}

/** The same for two pieces that are alike, however they are drawn. */
export const likeness = (piece: readonly string[]): string =>
  turnsOf(piece)
    .map((o) => o.key)
    .sort()
    .join(" ");
