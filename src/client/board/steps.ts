// A step on a grid, shared by the boards that walk a piece one cell at a
// time: how a key press, a drag, a swipe or a tap becomes a direction. Cells
// are indexes (x + y * w). No DOM, no i18n.

export type Dir = "U" | "D" | "L" | "R";

/** One step of each direction, in cells. */
export const DELTA: Record<Dir, [number, number]> = {
  U: [0, -1],
  D: [0, 1],
  L: [-1, 0],
  R: [1, 0],
};

/** The cell one step `dir` from `at`, or -1 off a w x h board. */
export function target(w: number, h: number, at: number, dir: Dir): number {
  const x = (at % w) + DELTA[dir][0];
  const y = Math.floor(at / w) + DELTA[dir][1];
  return x < 0 || y < 0 || x >= w || y >= h ? -1 : y * w + x;
}

/** The step from cell `from` onto `to`, when they are side by side. */
export function adjacentDir(
  w: number,
  h: number,
  from: number,
  to: number,
): Dir | null {
  const dirs = Object.keys(DELTA) as Dir[];
  return dirs.find((d) => target(w, h, from, d) === to) ?? null;
}

/** The step a key press asks for: the arrows and W, A, S, D. */
export function dirOfKey(key: string): Dir | null {
  switch (key.length === 1 ? key.toLowerCase() : key) {
    case "ArrowUp":
    case "w":
      return "U";
    case "ArrowDown":
    case "s":
      return "D";
    case "ArrowLeft":
    case "a":
      return "L";
    case "ArrowRight":
    case "d":
      return "R";
    default:
      return null;
  }
}

const toward = (d: number, neg: Dir, pos: Dir): Dir => (d < 0 ? neg : pos);

/**
 * The steps a drag asks for, from the walked piece's cell toward the finger
 * (board units, cell (x, y) spans x..x+1): none while the finger is on that
 * cell; else the axis with the larger reach first, then the other
 * one when the finger is past that cell's edge too (so a drag round a
 * corner still finds the open way). Always orthogonal.
 */
export function followDirs(
  at: readonly [number, number],
  p: { x: number; y: number },
): Dir[] {
  const dx = p.x - (at[0] + 0.5);
  const dy = p.y - (at[1] + 0.5);
  const out: Dir[] = [];
  // Strictly past the edge: a finger right on it stays put, never bouncing
  // between the two cells it touches.
  const x = Math.abs(dx) > 0.5 ? toward(dx, "L", "R") : null;
  const y = Math.abs(dy) > 0.5 ? toward(dy, "U", "D") : null;
  if (Math.abs(dx) >= Math.abs(dy)) {
    if (x) out.push(x);
    if (y) out.push(y);
  } else {
    if (y) out.push(y);
    if (x) out.push(x);
  }
  return out;
}

/**
 * The one step of a swipe that moved (dx, dy) board units: along the axis
 * it moved more, once it moved at least `min`; else none.
 */
export function swipeDir(dx: number, dy: number, min: number): Dir | null {
  if (!(Math.max(Math.abs(dx), Math.abs(dy)) >= min)) return null;
  return Math.abs(dx) >= Math.abs(dy)
    ? toward(dx, "L", "R")
    : toward(dy, "U", "D");
}
