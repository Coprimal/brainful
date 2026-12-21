/** Board sizing in px. Pure: no DOM, no i18n. */
export const CELL_MAX = 52;
export const BOARD_MAX = 380;
/** Clue disc diameter as a share of the cell. */
export const DISC_RATIO = 0.58;

export type BoardSize = {
  cell: number;
  disc: number;
  width: number;
  height: number;
};

/**
 * Fixed cell size (CELL_MAX) so a small grid gives a small board. The board never
 * exceeds BOARD_MAX or the available width; past that the cell shrinks.
 */
export function boardSize(
  w: number,
  h: number,
  availableWidth: number,
): BoardSize {
  const cols = Math.max(1, w);
  const rows = Math.max(1, h);
  const room = Math.max(0, Math.min(availableWidth, BOARD_MAX));
  const cell = Math.max(
    1,
    Math.min(CELL_MAX, Math.floor(room / Math.max(cols, rows))),
  );
  return {
    cell,
    disc: Math.round(cell * DISC_RATIO),
    width: cell * cols,
    height: cell * rows,
  };
}

/** Room around a Grid, in cell units (keep equal to PAD in Grid.tsx). */
export const GRID_PAD = 0.05;

export type GutterSize = {
  /** px per cell, not rounded (the layout scales in fractions). */
  cell: number;
  /** The whole board, gutters included. */
  width: number;
  height: number;
};

/**
 * A Grid with clue gutters beside it: `left` cell units to its left and `top`
 * above it. The whole, gutters included, keeps to BOARD_MAX and the
 * available width; a cell is never wider than the Grid's own (boardSize), so
 * the Grid always fills its share and the clues stay on its cells.
 */
export function gutterSize(
  w: number,
  h: number,
  left: number,
  top: number,
  availableWidth: number,
): GutterSize {
  const across = Math.max(0, left) + Math.max(1, w) + 2 * GRID_PAD;
  const down = Math.max(0, top) + Math.max(1, h) + 2 * GRID_PAD;
  const most = boardSize(w, h, Number.POSITIVE_INFINITY).cell;
  const width = Math.max(0, Math.min(availableWidth, BOARD_MAX, most * across));
  const cell = width / across;
  return { cell, width, height: cell * down };
}
