import { type Rating, rateBy } from "../rating.ts";
import { blocked, type Cell, type TrailData } from "./trail-sim.ts";
import { DRAWN_BUDGET, solve } from "./trail-solve.ts";

// How hard a trail level is (Trail), for the level editor: it walks the first
// solution found and counts the cells where the player has to choose.

/** Points for each cell: more to cover. */
const CELL_POINTS = 0.5;
/** Points for each step from one number to the next, on average. */
const GAP_POINTS = 0.3;
/** Points for each cell on the way with a real choice of the next step. */
const CHOICE_POINTS = 2;
/** Points for each wall: one more thing to look at. */
const WALL_POINTS = 0.5;
/**
 * Where medium and hard begin: about 5x5 and 7x7 with usual numbers. 4x4 is
 * medium only when it has unusually many choices.
 */
const CUTS = [19, 48] as const;

/**
 * An estimate of how hard the board is. "unrated" for invalid data and when
 * no solution is found within the budget. Never throws.
 */
export function rate(data: unknown, budget = DRAWN_BUDGET): Rating | "unrated" {
  const path = solve(data, budget);
  if (!path) return "unrated";
  const d = data as TrailData;
  const { w, h, clues, walls = [] } = d;
  const clue = new Map(clues.map((c) => [c.y * w + c.x, c.n]));
  const cells = path.map(([x, y]) => y * w + x);
  const end = cells.at(-1);
  const beside = (i: number) => {
    const at: Cell = [i % w, Math.floor(i / w)];
    return path
      .filter(([x, y]) => Math.abs(x - at[0]) + Math.abs(y - at[1]) === 1)
      .filter((cell) => !blocked(d, at, cell))
      .map(([x, y]) => y * w + x);
  };

  // Cells the walk has not reached yet, and the number it has to meet next.
  const left = new Set(cells);
  let next = 1;
  let choices = 0;
  for (const at of cells) {
    left.delete(at);
    if (clue.has(at)) next++;
    const free = beside(at).filter((i) => left.has(i));
    // A step is ruled out at once when it takes a wrong number, ends the path
    // too early, or leaves a cell beside this one without a way in and out.
    const steps = free.filter(
      (to) =>
        to !== end &&
        (clue.get(to) ?? next) === next &&
        free.every(
          (i) =>
            i === to ||
            beside(i).filter((j) => left.has(j)).length >= (i === end ? 1 : 2),
        ),
    );
    if (steps.length > 1) choices++;
  }

  const score =
    CELL_POINTS * w * h +
    (GAP_POINTS * (w * h - 1)) / (clues.length - 1) +
    CHOICE_POINTS * choices +
    WALL_POINTS * walls.length;
  return rateBy(Math.round(score), CUTS, {
    en: `A path through ${w * h} cells and ${clues.length} numbers, with ${choices || "no"} real ${choices === 1 ? "choice" : "choices"} on the way`,
    vi: `Đường đi qua ${w * h} ô và ${clues.length} số, ${choices ? `có ${choices}` : "không có"} chỗ phải chọn hướng`,
  });
}
