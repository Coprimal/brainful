import {
  type Board,
  capOf,
  count,
  type Heights,
  startOf,
} from "./shadow-sim.ts";

// The search of a Shadows level. A tower of height v can only serve a column
// or row that wants v, and a cell whose column and row want different heights
// serves the lower one at most, so each height is settled on its own.

/** The smallest sets of cells that serve every column and row wanting `v`. */
function setsFor(board: Board, v: number): number[][] {
  const { n, marked, front, side } = board;
  const all = Array.from({ length: n }, (_, i) => i);
  /** For each line that wants v: its cells where a tower of v may stand. */
  const lines = [
    ...all.filter((x) => front[x] === v).map((x) => all.map((y) => y * n + x)),
    ...all.filter((y) => side[y] === v).map((y) => all.map((x) => y * n + x)),
  ].map((cells) => cells.filter((i) => marked[i] && capOf(board, i) >= v));
  let best: number[][] = [];
  let size = Number.POSITIVE_INFINITY;
  const go = (k: number, cells: number[]) => {
    if (cells.length > size) return;
    let next = k;
    while (lines[next]?.some((i) => cells.includes(i))) next++;
    const line = lines[next];
    if (!line) {
      if (cells.length < size) best = [];
      size = cells.length;
      best.push(cells);
      return;
    }
    for (const i of line) go(next + 1, [...cells, i]);
  };
  go(0, []);
  return best;
}

/** The building with the fewest cubes that is closest to `heights`. */
export function nearest(board: Board, heights: Heights): number[] {
  const out = startOf(board);
  for (let v = 2; v <= board.top; v++) {
    /** What more it takes to have v here than 1. */
    const cost = (cells: number[]) =>
      cells.reduce((sum, i) => {
        const h = heights[i] ?? 0;
        return sum + Math.abs(v - h) - Math.abs(1 - h);
      }, 0);
    const sets = setsFor(board, v);
    const set = sets.reduce(
      (a, b) => (cost(b) < cost(a) ? b : a),
      sets[0] ?? [],
    );
    for (const i of set) out[i] = v;
  }
  return out;
}

/** The fewest cubes that fill both outlines. */
export const fewest = (board: Board): number =>
  count(nearest(board, startOf(board)));

/**
 * An easy board: every height above 1 is wanted by one column and one row, and
 * a tower stands where they cross. So there is nothing to choose.
 */
export function isPlain({ n, top, marked, front, side }: Board): boolean {
  for (let v = 2; v <= top; v++) {
    const wants = (line: number[]) => line.filter((h) => h === v).length;
    if (wants(front) === 0 && wants(side) === 0) continue;
    if (wants(front) !== 1 || wants(side) !== 1) return false;
    if (!marked[side.indexOf(v) * n + front.indexOf(v)]) return false;
  }
  return true;
}
