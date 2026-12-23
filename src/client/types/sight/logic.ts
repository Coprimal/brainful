import {
  check,
  flip,
  linesOf,
  NONE,
  SIDES,
  type Side,
  type SightData,
  seen,
  shapesOf,
} from "../../../core/types/sight-sim.ts";
import {
  deduce,
  looks,
  openOptions,
  solve,
} from "../../../core/types/sight-solve.ts";

// The pure part of the sight board: what a cell can be made, which cells
// clash, how a view at the edge stands, and the next hint. No DOM, no i18n.

/** The player's note that a cell is empty; a cell not decided yet is NONE. */
export const MARK = "x";

/** Row by row: "a" to "c", MARK or NONE. */
export type Board = readonly string[];
export type Pos = { x: number; y: number };

export const cellOf = (board: Board, { x, y }: Pos): string =>
  board[y]?.[x] ?? NONE;

export const startBoard = (d: SightData): Board =>
  d.givens ?? Array.from({ length: d.n }, () => NONE.repeat(d.n));

export const isGiven = (d: SightData, at: Pos): boolean =>
  cellOf(startBoard(d), at) !== NONE;

/** The board with `c` in cell `at`; the same board when nothing changes. */
export function setCell(d: SightData, board: Board, at: Pos, c: string): Board {
  if (isGiven(d, at) || cellOf(board, at) === c) return board;
  return board.map((r, y) =>
    y === at.y ? r.slice(0, at.x) + c + r.slice(at.x + 1) : r,
  );
}

/** What another tap on the same cell makes of it: each shape, MARK, nothing. */
export function nextInCell(d: SightData, c: string): string {
  const all = [NONE, ...shapesOf(d), MARK];
  return all[(all.indexOf(c) + 1) % all.length] ?? NONE;
}

/** What a key writes: 1 to 3 a shape, 0 or X the note, Backspace nothing. */
export function keyCell(d: SightData, key: string): string | null {
  if (key === "Backspace" || key === "Delete") return NONE;
  if (key === "0" || key.toLowerCase() === "x") return MARK;
  return /^[1-3]$/.test(key) ? (shapesOf(d)[Number(key) - 1] ?? null) : null;
}

/** The board as handed in: a note counts as an empty cell. */
export const rowsOf = (board: Board): string[] =>
  board.map((r) => r.replaceAll(MARK, NONE));

/** Keys "x,y" of the cells that break a rule with another one of their row
 * or column: a shape twice, or more notes than there are empty cells. */
export function clashes(d: SightData, board: Board): Set<string> {
  const out = new Set<string>();
  linesOf(board).forEach((line, i) => {
    for (const c of [...shapesOf(d), MARK]) {
      const most = c === MARK ? d.n - d.shapes : 1;
      if (line.split(c).length - 1 <= most) continue;
      [...line].forEach((e, k) => {
        if (e === c) out.add(i < d.n ? `${k},${i}` : `${i - d.n},${k}`);
      });
    }
  });
  return out;
}

export type View = {
  side: Side;
  /** Its row or column. */
  at: number;
  shape: string;
  /** "met": its line has every shape, and this one is seen first. "broken":
   * another shape is sure to be seen first. */
  state: "open" | "met" | "broken";
};

/** The line a view looks along, from its side on. */
function lineFrom(board: Board, side: Side, at: number): string {
  const across = side === "left" || side === "right";
  const line = linesOf(board)[across ? at : board.length + at] ?? "";
  return side === "left" || side === "top" ? line : flip(line);
}

/** Every shape at the edge, and how it stands. */
export const viewsOf = (d: SightData, board: Board): View[] =>
  SIDES.flatMap((side) =>
    [...d[side]].flatMap((shape, at): View[] => {
      if (shape === NONE) return [];
      const line = lineFrom(board, side, at);
      const full = shapesOf(d).every((s) => line.includes(s));
      // Once every shape is there, the cells left open are empty.
      const first = seen(line.replaceAll(MARK, full ? NONE : ""));
      const sure =
        full || line.includes(shape) || line.replaceAll(MARK, "")[0] === first;
      const state =
        first === NONE || !sure
          ? "open"
          : first !== shape
            ? "broken"
            : full
              ? "met"
              : "open";
      return [{ side, at, shape, state }];
    }),
  );

/** A submission's board, only when the core rules accept it; else the start. */
export function reviewBoard(d: SightData, submission: unknown): Board {
  const rows = (submission as { rows?: unknown } | null)?.rows;
  return check(d, rows).ok ? (rows as string[]) : startBoard(d);
}

// One solve per level data object (the hint button may be pressed many times).
const solutions = new WeakMap<SightData, Board | null>();

/**
 * One hint: clears a wrong cell; when there is none, puts down the shape that
 * is easiest to find: one that a look at a single row or column settles,
 * else one that a few looks do. Null when solved or unsolvable.
 */
export function nextHint(
  d: SightData,
  board: Board,
): (Pos & { c: string }) | null {
  if (!solutions.has(d)) solutions.set(d, solve(d));
  const goal = solutions.get(d);
  if (!goal) return null;
  const cells = goal.flatMap((r, y) =>
    [...r].map((c, x) => ({ x, y, c, now: cellOf(board, { x, y }) })),
  );
  const wrong = cells.find(
    ({ c, now }) => now !== NONE && now !== (c === NONE ? MARK : c),
  );
  if (wrong) return { x: wrong.x, y: wrong.y, c: NONE };

  const known = openOptions(d).map((r, y) =>
    r.map((o, x) => {
      const now = cellOf(board, { x, y });
      return now === NONE ? o : now === MARK ? NONE : now;
    }),
  );
  const [byRow, byCol] = looks(d, known);
  const later = deduce(d, known);
  /** How far a cell is from being settled. */
  const far = ({ x, y }: Pos) =>
    byRow[y]?.[x]?.length === 1 || byCol[y]?.[x]?.length === 1
      ? 0
      : (later[y]?.[x]?.length ?? 1);
  let best: (Pos & { c: string }) | null = null;
  for (const { x, y, c, now } of cells)
    if (c !== NONE && now === NONE && (!best || far({ x, y }) < far(best)))
      best = { x, y, c };
  return best;
}
