import {
  type Board,
  boardOf,
  check,
  DIRS,
  type Dir,
  type Gap,
  nearOf,
  stepTo,
} from "../../../core/types/labyrinth-sim.ts";
import {
  cameFrom,
  movesOf,
  wayTo,
} from "../../../core/types/labyrinth-solve.ts";

// The pure part of the labyrinth board. There is one way to each cell, so the
// line is known by the cell where it ends: walking on makes it longer, walking
// back rubs it out. Also where a drag, a tap and a hint lead. No DOM, no i18n.

export type { Board, Dir, Gap };
export { DIRS, stepTo };

export type Maze = {
  b: Board;
  /** Per cell the one before it on the way from the entrance. */
  from: readonly number[];
  /** The cells of the way through. */
  way: readonly number[];
};

/** The maze of a level that passed the schema, else null. */
export function mazeOf(data: unknown): Maze | null {
  const b = boardOf(data);
  if (!b) return null;
  const from = cameFrom(b);
  return { b, from, way: wayTo(from, b.out.cell) };
}

/** The cells of the line that ends at cell `at`, the entrance's first. */
export const lineTo = (m: Maze, at: number): number[] => wayTo(m.from, at);

/** What is handed in for the line that ends at `at`. */
export const submissionOf = (m: Maze, at: number) => ({
  moves: movesOf(m.b, lineTo(m, at)),
});

/** The cell under a point in board units; -1 off the board. */
export function cellOf({ w, h }: Board, p: { x: number; y: number }): number {
  const x = Math.floor(p.x);
  const y = Math.floor(p.y);
  return x < 0 || y < 0 || x >= w || y >= h ? -1 : y * w + x;
}

/** How many steps it is from cell a to cell c through the passages. */
export function apart(m: Maze, a: number, c: number): number {
  const one = lineTo(m, a);
  const two = lineTo(m, c);
  let same = 0;
  while (same < one.length && one[same] === two[same]) same++;
  return one.length + two.length - 2 * same;
}

/** The line ends at the exit: `to`, or the exit when it lies on the way. */
const upToExit = (m: Maze, to: number): number =>
  lineTo(m, to).includes(m.b.out.cell) ? m.b.out.cell : to;

/** The finger is this near to the middle of a cell to be led round a wall. */
const INSIDE = 0.3;

/**
 * Where a drag at `p` takes the head of the line: the finger's cell when the
 * way there is no longer than straight, or two steps longer, which is once
 * round the end of a wall (then only with the finger well inside the cell, so
 * that a hand near a wall does not flip over it). Null: too far round.
 */
export function leadTo(
  m: Maze,
  at: number,
  p: { x: number; y: number },
): number | null {
  const { w } = m.b;
  const to = cellOf(m.b, p);
  if (to < 0) return null;
  const dx = Math.abs((to % w) - (at % w));
  const dy = Math.abs(Math.floor(to / w) - Math.floor(at / w));
  const round = apart(m, at, to) - dx - dy;
  if (round === 0) return upToExit(m, to);
  const off = Math.max(Math.abs((p.x % 1) - 0.5), Math.abs((p.y % 1) - 0.5));
  return round === 2 && off <= INSIDE ? upToExit(m, to) : null;
}

/** Where a tap on cell `to` leads: back along the line, or straight on
 * through open passages; null when it leads nowhere. */
export function tapTo(m: Maze, at: number, to: number): number | null {
  if (to === at) return null;
  if (lineTo(m, at).includes(to)) return to;
  for (const dir of DIRS)
    for (let i = stepTo(m.b, at, dir); i >= 0; i = stepTo(m.b, i, dir))
      if (i === to) return upToExit(m, to);
  return null;
}

/**
 * Where a hint leads: out of a wrong way back to where it left the right one,
 * else on to the next place where the way forks, or to the exit.
 */
export function hintTo(m: Maze, at: number): number {
  const k = m.way.indexOf(at);
  if (k < 0) {
    const back = lineTo(m, at).reverse();
    return back.find((i) => m.way.includes(i)) ?? at;
  }
  const on = m.way.slice(k + 1);
  return on.find((i) => nearOf(m.b, i).length > 2) ?? m.b.out.cell;
}

/** Where a review's line ends: at the exit when verify accepts it. */
export function reviewAt(m: Maze, submission: unknown): number {
  const moves = (submission as { moves?: unknown } | null)?.moves;
  return typeof moves === "string" && check(m.b, moves).ok
    ? m.b.out.cell
    : m.b.in.cell;
}

/** All walls and the frame with its two gaps, as one path in cell units. Walls
 * in a row are one stroke, so nothing shows where two cells meet. */
export function wallPath({ w, h, right, below, ...b }: Board): string {
  const gap = (side: Gap["side"], cell: number) =>
    [b.in, b.out].some((g) => g.side === side && g.cell === cell);
  const parts: string[] = [];
  /** The strokes along one line: from `a` on while there is a wall. */
  const strokes = (
    n: number,
    wall: (k: number) => boolean,
    draw: (a: number, z: number) => string,
  ) => {
    for (let a = 0; a < n; a++) {
      if (!wall(a)) continue;
      let z = a + 1;
      while (z < n && wall(z)) z++;
      parts.push(draw(a, z));
      a = z;
    }
  };
  for (let y = 0; y <= h; y++)
    strokes(
      w,
      (x) =>
        y === 0
          ? !gap("T", x)
          : y === h
            ? !gap("B", (h - 1) * w + x)
            : below[(y - 1) * w + x] === true,
      (a, z) => `M${a} ${y}H${z}`,
    );
  for (let x = 0; x <= w; x++)
    strokes(
      h,
      (y) =>
        x === 0
          ? !gap("L", y * w)
          : x === w
            ? !gap("R", y * w + w - 1)
            : right[y * w + x - 1] === true,
      (a, z) => `M${x} ${a}V${z}`,
    );
  return parts.join("");
}
