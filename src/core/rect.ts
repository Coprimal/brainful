// Rectangles of whole cells, for the types that draw them on a grid. No zod,
// as the client views use it too.

export type Cell = { x: number; y: number };
/** A rectangle: top-left cell (x, y), w columns wide, h rows high. */
export type Rect = { x: number; y: number; w: number; h: number };

const isInt = (v: unknown): v is number => Number.isInteger(v);

/** Whether `v` is a rectangle of whole cells inside a w x h board. */
export function isRect(v: unknown, w: number, h: number): v is Rect {
  const r = (v ?? {}) as Partial<Record<string, unknown>>;
  return (
    isInt(r.x) &&
    isInt(r.y) &&
    isInt(r.w) &&
    isInt(r.h) &&
    r.x >= 0 &&
    r.y >= 0 &&
    r.w >= 1 &&
    r.h >= 1 &&
    r.x + r.w <= w &&
    r.y + r.h <= h
  );
}

/** The rectangle with corners a and b (any two opposite cells). */
export function rectOf(a: Cell, b: Cell): Rect {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    w: Math.abs(a.x - b.x) + 1,
    h: Math.abs(a.y - b.y) + 1,
  };
}

/** Whether cell (x, y) lies in r. */
export function inRect(r: Rect, x: number, y: number): boolean {
  return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
}

/** Whether two rectangles are the same cells. */
export const sameRect = (a: Rect, b: Rect) =>
  a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;

/** The plain rectangle of a richer one: a submission's shape (strict). */
export const bare = ({ x, y, w, h }: Rect): Rect => ({ x, y, w, h });

/** Plain rectangles in reading order: a submission's list. */
export const rectsOf = (rects: readonly Rect[]): Rect[] =>
  rects.map(bare).sort((a, b) => a.y - b.y || a.x - b.x);
