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
