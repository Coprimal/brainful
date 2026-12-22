import {
  type Board,
  beside,
  check,
  flow,
  leaksAt,
  type PipesData,
  parseRows,
  rowsOf,
  SIDES,
  sourceOf,
  turned,
} from "../../../core/types/pipes-sim.ts";
import { solve } from "../../../core/types/pipes-solve.ts";

// The pure part of the pipes board. The list of turns, in the order played,
// is the one source of truth: the tiles are the level's own with their turns
// added up, undo pops the list, and the submission is the tiles as rows. Also
// where the water goes (core `flow`, so the view and verify agree) and the
// hint: one wrong tile to its right position. No DOM, no i18n.

/** Tile `i` turned `by` quarters clockwise. */
export type Turn = { i: number; by: number };

export const startOf = (d: PipesData): Board =>
  parseRows(d.rows) ?? { w: 0, h: 0, tiles: [] };

/** Quarters each tile has been turned: they add up, so a tile always turns on. */
export function quarters(start: Board, turns: readonly Turn[]): number[] {
  const q = start.tiles.map(() => 0);
  for (const { i, by } of turns) q[i] = (q[i] ?? 0) + by;
  return q;
}

export const boardOf = (start: Board, turns: readonly Turn[]): Board => {
  const q = quarters(start, turns);
  return { ...start, tiles: start.tiles.map((t, i) => turned(t, q[i] ?? 0)) };
};

/** The turns with one more on tile `i`; the same list for a cross, which
 * looks alike either way. */
export function addTurn(
  start: Board,
  turns: readonly Turn[],
  i: number,
): readonly Turn[] {
  const tile = start.tiles[i];
  return !tile || tile === 15 ? turns : [...turns, { i, by: 1 }];
}

export const submissionOf = (b: Board) => ({ rows: rowsOf(b.w, b.tiles) });

/** The clockwise quarters from `from` to `to`; -1 when they are other tiles. */
const quartersTo = (from: number, to: number): number =>
  SIDES.findIndex((n) => turned(from, n) === to);

/** The turns that make a solved submission's board; none when it isn't one. */
export function reviewTurns(d: PipesData, submission: unknown): Turn[] {
  const rows = (submission as { rows?: unknown } | null)?.rows;
  const goal = check(d, rows).ok ? parseRows(rows) : null;
  if (!goal) return [];
  return startOf(d).tiles.flatMap((t, i) => {
    const by = quartersTo(t, goal.tiles[i] ?? 0);
    return by > 0 ? [{ i, by }] : [];
  });
}

/** The side water enters tile `i` at; -1 for the source and a dry tile. */
export const inletOf = (b: Board, depth: readonly number[], i: number) =>
  SIDES.findIndex((k) => {
    const n = beside(b.w, b.h, i, k);
    if (n < 0 || depth[n] === -1 || leaksAt(b, i, k)) return false;
    return (
      ((b.tiles[i] ?? 0) & (1 << k)) !== 0 && depth[n] === (depth[i] ?? 0) - 1
    );
  });

/** The sides where water runs out of tile `i`. */
export const leaksOf = (b: Board, depth: readonly number[], i: number) =>
  depth[i] === -1 ? [] : SIDES.filter((k) => leaksAt(b, i, k));

/** Finds the solution once; then each hint is a look at the board. */
export function createHints(d: PipesData) {
  let goal: { tiles: number[]; order: number[] } | null | undefined;

  /** The solved tiles, and all cells from the source out along the water. */
  const prepare = () => {
    if (goal !== undefined) return goal;
    const board = parseRows(solve(d));
    if (!board) goal = null;
    else {
      const depth = flow(board, sourceOf(d));
      const order = depth
        .map((_, i) => i)
        .sort((a, b) => (depth[a] ?? 0) - (depth[b] ?? 0));
      goal = { tiles: board.tiles, order };
    }
    return goal;
  };

  /** Turns the wrong tile nearest to the source to its right position. */
  const next = (b: Board): Turn | null => {
    const g = prepare();
    const i = g?.order.find((c) => b.tiles[c] !== g.tiles[c]);
    if (!g || i === undefined) return null;
    return { i, by: quartersTo(b.tiles[i] ?? 0, g.tiles[i] ?? 0) };
  };

  return { prepare, next };
}
