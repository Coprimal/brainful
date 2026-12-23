// Painting along a line, for the boards where a drag repeats its first cell's
// change (nonogram, fleet). Pure: no DOM.

export type Cell = { x: number; y: number };

/** x: along a row; y: along a column. */
export type Axis = "x" | "y";

/**
 * The axis a drag from `a` locks to once the pointer is on cell `b`, or null
 * while it is still on `a`. A diagonal step goes to the longer way, a tie to
 * the row.
 */
export function lockAxis(a: Cell, b: Cell): Axis | null {
  const dx = Math.abs(b.x - a.x);
  const dy = Math.abs(b.y - a.y);
  if (dx === 0 && dy === 0) return null;
  return dx >= dy ? "x" : "y";
}

/**
 * The cells of a drag from `a` toward `b` on `axis`, `a` first: `b`
 * projected onto a's row (x) or column (y) and kept on the board. Only `a`
 * without an axis.
 */
export function linePath(
  a: Cell,
  b: Cell,
  axis: Axis | null,
  w: number,
  h: number,
): Cell[] {
  if (!axis) return [a];
  const out: Cell[] = [];
  if (axis === "x") {
    const to = Math.min(w - 1, Math.max(0, b.x));
    const step = to >= a.x ? 1 : -1;
    for (let x = a.x; x !== to + step; x += step) out.push({ x, y: a.y });
  } else {
    const to = Math.min(h - 1, Math.max(0, b.y));
    const step = to >= a.y ? 1 : -1;
    for (let y = a.y; y !== to + step; y += step) out.push({ x: a.x, y });
  }
  return out;
}

/** `base` with every cell of `path` that holds `from` turned to `to`. */
export function paint<T>(
  base: readonly T[],
  w: number,
  path: readonly Cell[],
  from: T,
  to: T,
): T[] {
  const next = [...base];
  for (const { x, y } of path) {
    const i = y * w + x;
    if (next[i] === from) next[i] = to;
  }
  return next;
}
