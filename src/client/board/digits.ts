// The pure part of the boards that take a digit per cell: writing one, the
// cells that clash and the next hint. A grid is n strings of n chars, a digit
// or `.` (empty), the same shape the core verifiers take. No DOM, no i18n.

export const EMPTY = ".";

export type Grid = string[];
export type Pos = { r: number; c: number };
/** A level whose `givens` are locked digits. */
export type Givens = { givens: string[] };
/** Whether two cells may not hold the same digit (a cell is its own peer). */
export type Peers = (a: Pos, b: Pos) => boolean;

export const cellOf = (g: Grid, r: number, c: number) => g[r]?.[c] ?? EMPTY;

/** Whether cell (r, c) holds a given (locked) digit. */
export function isGiven(data: Givens, r: number, c: number): boolean {
  return cellOf(data.givens, r, c) !== EMPTY;
}

/**
 * The grid with digit `d` (or `.` to erase) in cell (r, c). The same grid
 * object comes back when nothing changes: a given, the same digit, an erase
 * on an empty cell or a cell off the board.
 */
export function setCell(
  data: Givens,
  grid: Grid,
  r: number,
  c: number,
  d: string,
): Grid {
  const n = data.givens.length;
  if (r < 0 || c < 0 || r >= n || c >= n) return grid;
  if (isGiven(data, r, c) || cellOf(grid, r, c) === d) return grid;
  return grid.map((row, i) =>
    i === r ? row.slice(0, c) + d + row.slice(c + 1) : row,
  );
}

/** Whether every cell holds a digit: time to hand the grid to the verifier. */
export function full(grid: Grid): boolean {
  return grid.every((row) => !row.includes(EMPTY));
}

/** Every cell of a grid, row by row. */
export function cellsOf(grid: Grid): Pos[] {
  return grid.flatMap((row, r) => [...row].map((_, c) => ({ r, c })));
}

/** Keys "r,c" of every filled cell that shares its digit with a peer. */
export function repeats(grid: Grid, peers: Peers): Set<string> {
  const filled = cellsOf(grid).filter((p) => cellOf(grid, p.r, p.c) !== EMPTY);
  const out = new Set<string>();
  for (const a of filled)
    for (const b of filled)
      if (
        a !== b &&
        cellOf(grid, a.r, a.c) === cellOf(grid, b.r, b.c) &&
        peers(a, b)
      )
        out.add(`${a.r},${a.c}`);
  return out;
}

/** Digits (as chars) no peer of empty cell `at` holds yet. */
export function candidates(grid: Grid, at: Pos, peers: Peers): string[] {
  const used = new Set(
    cellsOf(grid)
      .filter((p) => peers(at, p))
      .map((p) => cellOf(grid, p.r, p.c)),
  );
  return grid.map((_, i) => String(i + 1)).filter((d) => !used.has(d));
}

export type Hint = Pos & { d: string };

/**
 * One hint toward the solution `sol`: the first wrong digit (row by row) gets
 * the right one; with none wrong, the empty cell with the fewest digits left
 * by `left` (the most deducible; the first one on a tie) gets its digit. Null
 * when solved.
 */
export function hintToward(
  sol: Grid,
  grid: Grid,
  left: (at: Pos) => number,
): Hint | null {
  const off = cellsOf(grid)
    .map((p) => ({ ...p, d: cellOf(sol, p.r, p.c) }))
    .filter((p) => cellOf(grid, p.r, p.c) !== p.d);
  const wrong = off.find((p) => cellOf(grid, p.r, p.c) !== EMPTY);
  if (wrong) return wrong;
  let best: Hint | null = null;
  let fewest = Number.POSITIVE_INFINITY;
  for (const p of off) {
    const n = left(p);
    if (n < fewest) {
      fewest = n;
      best = p;
    }
  }
  return best;
}
