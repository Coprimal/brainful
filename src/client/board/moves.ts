// The pure part of a board where one piece at a time moves from its cell to an
// empty one (MoveBoard.tsx): the cells, the pieces, where the keys go. The
// moves made so far are the one source of truth; undo pops one. No DOM, no
// i18n.

/** Cell i is (i % w, floor(i / w)); `open`: whether the board has it. */
export type Cells = { w: number; h: number; open: readonly boolean[] };
export type Move = { from: number; to: number };
/** A piece by its own number (the cell it began on), so that it can be
 * followed from cell to cell. */
export type Piece = { id: number; at: number };

/** What a type tells the board about its rules. `M` may carry more than the
 * two cells. */
export type Game<M extends Move> = Cells & {
  /** The pieces still on the board after the moves. */
  pieces: (moves: readonly M[]) => Piece[];
  /** Every move that can be made then. */
  ways: (moves: readonly M[]) => readonly M[];
  solved: (moves: readonly M[]) => boolean;
  /** A review's moves, only when they solve the board; else none. */
  review: (submission: unknown) => readonly M[];
  /** The moves after a hint: one more, or fewer (`back`) from a lost one. */
  hint: (moves: readonly M[]) => {
    moves: readonly M[];
    kind: "move" | "back";
  };
  /** The board can no longer be solved, and the player is told so. */
  isLost?: (moves: readonly M[]) => boolean;
};

/** Where cell i is, in cell units. */
export const spot = (b: Pick<Cells, "w">, i: number) => ({
  x: i % b.w,
  y: Math.floor(i / b.w),
});

/** The cell at (x, y), or -1 where there is no board. */
export function openAt(b: Cells, x: number, y: number): number {
  if (x < 0 || y < 0 || x >= b.w || y >= b.h) return -1;
  const i = y * b.w + x;
  return b.open[i] ? i : -1;
}

/** Follows the pieces that start on `cells` through the moves; `taken`: the
 * cell a move clears besides, if any. */
export function follow<M extends Move>(
  cells: readonly number[],
  moves: readonly M[],
  taken?: (m: M) => number,
): Piece[] {
  let all = cells.map((i) => ({ id: i, at: i }));
  for (const m of moves) {
    const gone = taken?.(m);
    all = all
      .filter((p) => p.at !== gone)
      .map((p) => (p.at === m.from ? { ...p, at: m.to } : p));
  }
  return all;
}

const DIRS: Record<string, readonly [number, number]> = {
  ArrowUp: [0, -1],
  ArrowRight: [1, 0],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
};
export const isArrow = (key: string) => Object.hasOwn(DIRS, key);

/** The next cell an arrow goes to from `i`, over places with no board; the
 * same one when there is none that way. */
export function step(b: Cells, i: number, key: string): number {
  const [dx, dy] = DIRS[key] ?? [0, 0];
  let { x, y } = spot(b, i);
  if (dx === 0 && dy === 0) return i;
  for (;;) {
    x += dx;
    y += dy;
    if (x < 0 || y < 0 || x >= b.w || y >= b.h) return i;
    const to = openAt(b, x, y);
    if (to >= 0) return to;
  }
}

/** The move an arrow stands for: the one of `ways` that goes that way. */
export function wayBy<M extends Move>(
  b: Pick<Cells, "w">,
  ways: readonly M[],
  key: string,
): M | undefined {
  const [dx, dy] = DIRS[key] ?? [0, 0];
  return ways.find((m) => {
    const [p, q] = [spot(b, m.from), spot(b, m.to)];
    return Math.sign(q.x - p.x) === dx && Math.sign(q.y - p.y) === dy;
  });
}
