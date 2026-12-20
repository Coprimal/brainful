import type { RefObject } from "preact";
import { useEffect, useRef } from "preact/hooks";

export type Cell = { x: number; y: number };
export type Rect = { left: number; top: number; width: number; height: number };

/** Keep equal to PAD in Grid.tsx (room around the grid, in cell units). */
const PAD = 0.04;
/** Movement under this many px, without entering another cell, is a tap. */
export const TAP_SLOP_PX = 6;

/** Cell under a client point, or null outside the grid. Never uses event.target. */
export function cellAt(
  rect: Rect,
  point: { x: number; y: number },
  cols: number,
  rows: number,
  pad = PAD,
): Cell | null {
  if (rect.width <= 0 || rect.height <= 0) return null;
  const u = ((point.x - rect.left) / rect.width) * (cols + 2 * pad) - pad;
  const v = ((point.y - rect.top) / rect.height) * (rows + 2 * pad) - pad;
  const x = Math.floor(u);
  const y = Math.floor(v);
  if (x < 0 || y < 0 || x >= cols || y >= rows) return null;
  return { x, y };
}

/** Cells on the straight line from a (excluded) to b (included), in order. */
export function cellsBetween(a: Cell, b: Cell): Cell[] {
  const out: Cell[] = [];
  const dx = Math.abs(b.x - a.x);
  const dy = Math.abs(b.y - a.y);
  const sx = a.x < b.x ? 1 : -1;
  const sy = a.y < b.y ? 1 : -1;
  let err = dx - dy;
  let x = a.x;
  let y = a.y;
  while (x !== b.x || y !== b.y) {
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      y += sy;
    }
    out.push({ x, y });
  }
  return out;
}

export type BoardPointerOptions = {
  cols: number;
  rows: number;
  /** When false every event is ignored (inert board). */
  enabled?: boolean;
  onDown?: (cell: Cell) => void;
  /** Each new cell entered during a drag, in order, never the same twice in a row. */
  onEnter?: (cell: Cell) => void;
  /** End of the gesture; tap is true when it never left the first cell nor moved much. */
  onUp?: (tap: boolean) => void;
};

/** Attach pointer handling to the board root; opts is read fresh on every event. */
export function attachBoardPointer(
  el: Element,
  getOpts: () => BoardPointerOptions,
): () => void {
  let active: number | null = null;
  let last: Cell | null = null;
  let start = { x: 0, y: 0 };
  let dragged = false;

  const hit = (e: PointerEvent, o: BoardPointerOptions) =>
    cellAt(
      el.getBoundingClientRect(),
      { x: e.clientX, y: e.clientY },
      o.cols,
      o.rows,
    );

  const down = (e: PointerEvent) => {
    const o = getOpts();
    if (o.enabled === false) return;
    if (!e.isPrimary || (e.pointerType === "mouse" && e.button !== 0)) return;
    // A new primary pointerdown always starts a fresh gesture: drop a stale one.
    if (active !== null && e.pointerId === active) return;
    active = null;
    last = null;
    const cell = hit(e, o);
    if (!cell) return;
    active = e.pointerId;
    last = cell;
    start = { x: e.clientX, y: e.clientY };
    dragged = false;
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      // script-dispatched pointers have no active id; events still arrive.
    }
    o.onDown?.(cell);
  };

  const move = (e: PointerEvent) => {
    if (e.pointerId !== active || !last) return;
    const o = getOpts();
    if (o.enabled === false) return;
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) >= TAP_SLOP_PX)
      dragged = true;
    const cell = hit(e, o);
    if (!cell || (cell.x === last.x && cell.y === last.y)) return;
    for (const c of cellsBetween(last, cell)) o.onEnter?.(c);
    last = cell;
    dragged = true;
  };

  const end = (e: PointerEvent) => {
    if (e.pointerId !== active) return;
    const tap = !dragged;
    active = null;
    last = null;
    try {
      el.releasePointerCapture(e.pointerId);
    } catch {
      // already released or never captured.
    }
    getOpts().onUp?.(tap);
  };

  el.addEventListener("pointerdown", down as EventListener);
  el.addEventListener("pointermove", move as EventListener);
  el.addEventListener("pointerup", end as EventListener);
  el.addEventListener("pointercancel", end as EventListener);
  el.addEventListener("lostpointercapture", end as EventListener);
  return () => {
    el.removeEventListener("pointerdown", down as EventListener);
    el.removeEventListener("pointermove", move as EventListener);
    el.removeEventListener("pointerup", end as EventListener);
    el.removeEventListener("pointercancel", end as EventListener);
    el.removeEventListener("lostpointercapture", end as EventListener);
  };
}

/** Preact hook: attaches on mount, detaches on unmount; callbacks may change freely. */
export function useBoardPointer(
  rootRef: RefObject<Element>,
  opts: BoardPointerOptions,
): void {
  const latest = useRef(opts);
  latest.current = opts;
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    return attachBoardPointer(el, () => latest.current);
  }, [rootRef]);
}
