import type { RefObject } from "preact";
import { useEffect, useRef } from "preact/hooks";

export type Cell = { x: number; y: number };
export type Point = { x: number; y: number };
export type Rect = { left: number; top: number; width: number; height: number };

/** Keep equal to PAD in Grid.tsx (room around the grid, in cell units). */
const PAD = 0.05;
/** Movement under this many px, without entering another cell, is a tap. */
export const TAP_SLOP_PX = 6;

/**
 * A client point in board units (cell (x, y) spans x..x+1, y..y+1, the same
 * as the SVG viewBox), not floored and not clipped to the grid. Null only for
 * an empty rect.
 */
export function boardPoint(
  rect: Rect,
  point: Point,
  cols: number,
  rows: number,
  pad = PAD,
): Point | null {
  if (rect.width <= 0 || rect.height <= 0) return null;
  return {
    x: ((point.x - rect.left) / rect.width) * (cols + 2 * pad) - pad,
    y: ((point.y - rect.top) / rect.height) * (rows + 2 * pad) - pad,
  };
}

/** Cell under a client point, or null outside the grid. Never uses event.target. */
export function cellAt(
  rect: Rect,
  point: Point,
  cols: number,
  rows: number,
  pad = PAD,
): Cell | null {
  const u = boardPoint(rect, point, cols, rows, pad);
  if (!u) return null;
  const x = Math.floor(u.x);
  const y = Math.floor(u.y);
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
  /**
   * Room around the grid in cell units: the `pad` given to Grid. A press in
   * it counts for the nearest cell (the default is too thin to matter: such a
   * press is ignored).
   */
  pad?: number;
  /**
   * A second finger presses too, while the first is still down (it takes the
   * gesture over). For boards played with quick taps.
   */
  everyFinger?: boolean;
  /** `point` is the press in board units (see boardPoint). */
  onDown?: (cell: Cell, pointerType: string, point: Point) => void;
  /**
   * Each new cell entered during a drag, in order, never the same twice in a
   * row; `point` is the pointer now, in board units (see boardPoint).
   */
  onEnter?: (cell: Cell, pointerType: string, point: Point) => void;
  /**
   * The pointer during a gesture, in board units (may lie outside the grid),
   * at most once per animation frame. For direct-manipulation drawing.
   */
  onTrack?: (point: Point, pointerType: string) => void;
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
  // One layout read per gesture; dropped on resize or scroll, read again lazily.
  let rect: Rect | null = null;
  // The latest pointer in board units, flushed to onTrack once per frame.
  let point: Point | null = null;
  let kind = "";
  let frame = 0;

  const dirty = () => {
    rect = null;
  };
  const watch = (on: boolean) => {
    if (typeof window === "undefined") return;
    if (on) {
      window.addEventListener("resize", dirty);
      window.addEventListener("scroll", dirty, {
        capture: true,
        passive: true,
      });
    } else {
      window.removeEventListener("resize", dirty);
      window.removeEventListener("scroll", dirty, { capture: true });
    }
  };

  const flush = () => {
    frame = 0;
    if (active === null || !point) return;
    getOpts().onTrack?.(point, kind);
  };
  const schedule = () => {
    if (frame || typeof requestAnimationFrame !== "function") return;
    frame = requestAnimationFrame(flush);
  };
  const stop = () => {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    point = null;
    rect = null;
    watch(false);
  };

  const locate = (e: PointerEvent, o: BoardPointerOptions) => {
    rect ??= el.getBoundingClientRect();
    const { cols, rows, pad } = o;
    point = boardPoint(rect, { x: e.clientX, y: e.clientY }, cols, rows, pad);
    kind = e.pointerType;
    if (!point) return null;
    let x = Math.floor(point.x);
    let y = Math.floor(point.y);
    if (pad !== undefined) {
      if (Math.max(-point.x, point.x - cols) <= pad)
        x = Math.min(Math.max(x, 0), cols - 1);
      if (Math.max(-point.y, point.y - rows) <= pad)
        y = Math.min(Math.max(y, 0), rows - 1);
    }
    return x < 0 || y < 0 || x >= o.cols || y >= o.rows ? null : { x, y };
  };

  const down = (e: PointerEvent) => {
    const o = getOpts();
    if (o.enabled === false) return;
    if (!e.isPrimary && !o.everyFinger) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    // A new primary pointerdown always starts a fresh gesture: drop a stale one.
    if (active !== null && e.pointerId === active) return;
    if (active !== null) stop();
    active = null;
    last = null;
    rect = null;
    const cell = locate(e, o);
    if (!cell || !point) return;
    active = e.pointerId;
    last = cell;
    start = { x: e.clientX, y: e.clientY };
    dragged = false;
    watch(true);
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      // script-dispatched pointers have no active id; events still arrive.
    }
    o.onDown?.(cell, e.pointerType, point);
    schedule();
  };

  const move = (e: PointerEvent) => {
    if (e.pointerId !== active || !last) return;
    const o = getOpts();
    if (o.enabled === false) return;
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) >= TAP_SLOP_PX)
      dragged = true;
    const cell = locate(e, o);
    schedule();
    if (!cell || !point || (cell.x === last.x && cell.y === last.y)) return;
    for (const c of cellsBetween(last, cell))
      o.onEnter?.(c, e.pointerType, point);
    last = cell;
    dragged = true;
  };

  const end = (e: PointerEvent) => {
    if (e.pointerId !== active) return;
    const tap = !dragged;
    active = null;
    last = null;
    stop();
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
    stop();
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
