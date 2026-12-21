// How the path looks, pure (no DOM). Colour: step `at` of a path whose
// last step is `last` gets this share of --board-path-2 over --board-path.
// `last` comes from the board size, not the current path, so a cell keeps its
// colour while the path grows. CSS mixes them (board.css, `--bf-mix`).

/** Share of the end colour at step `at` (fractions allowed), 0 to 100. */
export function pathMix(at: number, last: number): number {
  if (!(last > 0)) return 0;
  return Math.round((Math.min(Math.max(at, 0), last) / last) * 100);
}

/** Inline style that sets `--bf-mix` for an element at step `at`. */
export function mixStyle(at: number, last: number): Record<string, string> {
  return { "--bf-mix": `${pathMix(at, last)}%` };
}

/** Length of the solve sheen's bright dash, in cells. */
export const SHEEN_CELLS = 1.6;

/**
 * The sheen's dash along a path of `steps` unit steps: one dash, a gap longer
 * than the path, and the dash offsets that start it just before the first
 * cell and end it just past the last (round caps stay hidden at both ends).
 */
export function sheenDash(steps: number): {
  dasharray: string;
  from: number;
  to: number;
} {
  const len = Math.max(0, steps);
  return {
    dasharray: `${SHEEN_CELLS} ${len + SHEEN_CELLS + 1}`,
    from: SHEEN_CELLS + 0.5,
    to: -(len + 0.5),
  };
}

export type TailPoint = { x: number; y: number };

/** Sideways drift (cells) a drag may have before its tail leaves its line. */
export const TAIL_SLACK = 0.25;

// Reach off the line of travel: nothing within the slack, then catching up
// so it meets the finger at the cell edge (0.5), where the next cell commits.
const slack = (d: number) =>
  d >= 0.5
    ? d
    : d <= TAIL_SLACK
      ? 0
      : ((d - TAIL_SLACK) * 0.5) / (0.5 - TAIL_SLACK);

/**
 * Where the live tail of a drag reaches, in board units (cell (x, y) has its
 * centre at x + 0.5, y + 0.5). The pointer is projected on each axis from the
 * head's centre, clamped to one cell, toward a neighbour `canEnter` allows (a
 * legal next cell, or the previous cell to show a retract); the longer reach
 * wins, so it is always orthogonal and draws like the committed path. On the
 * line of travel (through `prev` and the head) the tail follows the finger
 * exactly; across it, or anywhere without `prev`, a drift up to TAIL_SLACK is
 * ignored, so a hand that wanders off the centre line never flips the tail
 * sideways. The tip is continuous in the pointer, also across cell commits.
 */
export function tailPoint(
  head: readonly [number, number],
  point: TailPoint,
  canEnter: (cell: [number, number]) => boolean,
  prev?: readonly [number, number],
): TailPoint {
  const cx = head[0] + 0.5;
  const cy = head[1] + 0.5;
  const travel = prev ? (prev[0] !== head[0] ? "x" : "y") : undefined;
  let best: TailPoint = { x: cx, y: cy };
  let reach = 0;
  for (const axis of travel === "y" ? ["y", "x"] : ["x", "y"]) {
    const d = axis === "x" ? point.x - cx : point.y - cy;
    if (!(d !== 0 && Number.isFinite(d))) continue;
    const s = Math.sign(d);
    const raw = Math.min(Math.abs(d), 1);
    const len = axis === travel ? raw : slack(raw);
    // Ties keep the line of travel (it is tried first).
    if (len <= reach) continue;
    const x = axis === "x";
    if (!canEnter(x ? [head[0] + s, head[1]] : [head[0], head[1] + s]))
      continue;
    best = x ? { x: cx + s * len, y: cy } : { x: cx, y: cy + s * len };
    reach = len;
  }
  return best;
}
