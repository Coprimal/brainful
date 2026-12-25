import type { RefObject } from "preact";
import { useEffect, useRef } from "preact/hooks";
import { type Dir, type Point, screenDir, type View } from "../../core/iso.ts";
import { TAP_SLOP_PX } from "./pointer.ts";

// Touch and mouse on a 3D board: a tap on a face, a press that takes back, a
// swipe as a direction of the grid, or a drag that turns the board. The flat
// boards' pointer code needs a flat grid.

/** A finger that went this far has shown its direction (px). */
const SWIPE_PX = 14;
/** A finger held still this long takes back (ms); the same as on Balance. */
const HOLD_MS = 450;

/** A press that the type took: what comes of it (px from where it began). */
export type Held = {
  onMove: (dx: number, dy: number) => void;
  /** Let go after a move. */
  onDrop: () => void;
  /** It ended in another way: as if it never was. */
  onCancel: () => void;
  /** It never moved. */
  onTap: () => void;
};

export type IsoPointerOptions = {
  /** When false every event is ignored. */
  enabled?: boolean;
  /** At the angle the board turns to, for a swipe. */
  view?: View;
  /** What is drawn under a client point now. */
  pick: (x: number, y: number) => string | null;
  /**
   * For a type that draws its own things: takes a press on one of them, or
   * leaves it (null) to turn the board, with a finger up and down too.
   */
  grab?: (x: number, y: number, pointerType: string) => Held | null;
  onTap?: (id: string, pointerType: string) => void;
  /** Shift or Ctrl and a click, the right button, or a finger held still. */
  onBack?: (id: string, pointerType: string) => void;
  /**
   * A finger: one step as soon as the direction is clear, one for each swipe.
   * The mouse has no swipe, its drag turns the board.
   */
  onSwipe?: (dir: Dir, pointerType: string) => void;
  /**
   * Dragged so many px in all: turns the board, also when not enabled. With the
   * mouse any way; with a finger that has no swipe only sideways (`dy` is 0),
   * up and down it scrolls the page. With `grab` a finger does as the mouse.
   */
  onDrag?: (dx: number, dy: number) => void;
  onDrop?: () => void;
};

/** Attach pointer handling to the board; opts is read fresh on every event. */
export function attachIsoPointer(
  el: Element,
  getOpts: () => IsoPointerOptions,
): () => void {
  let active: number | null = null;
  let start: Point = { x: 0, y: 0 };
  // What was under the finger when it came down: the board may turn meanwhile.
  let hit: string | null = null;
  let isDone = false;
  let isBack = false;
  let isDrag = false;
  let held: Held | null = null;
  let timer = 0;

  const isSwiped = (e: PointerEvent, o: IsoPointerOptions) =>
    o.onSwipe !== undefined && o.enabled !== false && e.pointerType !== "mouse";

  const swipe = (e: PointerEvent, min: number) => {
    const { view, onSwipe } = getOpts();
    if (!view) return;
    const [dx, dy] = [e.clientX - start.x, e.clientY - start.y];
    const dir = screenDir(view, dx, dy, min);
    if (!dir) return;
    isDone = true;
    onSwipe?.(dir, e.pointerType);
  };

  const down = (e: PointerEvent) => {
    const o = getOpts();
    if (!e.isPrimary || (o.enabled === false && !o.onDrag)) return;
    const isMouse = e.pointerType === "mouse";
    isBack =
      o.onBack !== undefined &&
      o.enabled !== false &&
      isMouse &&
      (e.button === 2 || (e.button === 0 && (e.shiftKey || e.ctrlKey)));
    if (isMouse && e.button !== 0 && !isBack) return;
    clearTimeout(timer);
    active = e.pointerId;
    start = { x: e.clientX, y: e.clientY };
    hit = o.pick(e.clientX, e.clientY);
    isDone = false;
    isDrag = false;
    held =
      o.enabled === false
        ? null
        : (o.grab?.(e.clientX, e.clientY, e.pointerType) ?? null);
    if (o.onBack && o.enabled !== false && !isMouse && hit !== null) {
      timer = window.setTimeout(() => {
        const { enabled, onBack } = getOpts();
        if (active === null || hit === null || enabled === false) return;
        isDone = true;
        onBack?.(hit, e.pointerType);
      }, HOLD_MS);
    }
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      // script-dispatched pointers have no active id; events still arrive.
    }
  };

  const away = (e: PointerEvent) =>
    Math.hypot(e.clientX - start.x, e.clientY - start.y);

  const move = (e: PointerEvent) => {
    if (e.pointerId !== active || isDone) return;
    const o = getOpts();
    if (away(e) >= TAP_SLOP_PX) clearTimeout(timer);
    if (held) {
      if (!isDrag && away(e) < TAP_SLOP_PX) return;
      isDrag = true;
      held.onMove(e.clientX - start.x, e.clientY - start.y);
      return;
    }
    if (isSwiped(e, o)) {
      swipe(e, SWIPE_PX);
      return;
    }
    const isFree =
      e.pointerType === "mouse" ||
      (o.grab !== undefined && o.enabled !== false);
    if (!isDrag) {
      const dx = e.clientX - start.x;
      const dy = isFree ? e.clientY - start.y : 0;
      const far = Math.hypot(dx, dy);
      if (!o.onDrag || isBack || far < TAP_SLOP_PX) return;
      isDrag = true;
      // Less the slop, so that the board does not jump; a fast drag may come
      // as one long move, which counts.
      start = {
        x: start.x + (dx / far) * TAP_SLOP_PX,
        y: start.y + (dy / far) * TAP_SLOP_PX,
      };
      el.setAttribute("data-drag", "");
    }
    o.onDrag?.(e.clientX - start.x, isFree ? e.clientY - start.y : 0);
  };

  const drop = () => {
    isDrag = false;
    el.removeAttribute("data-drag");
    getOpts().onDrop?.();
  };

  const up = (e: PointerEvent) => {
    if (e.pointerId !== active) return;
    active = null;
    clearTimeout(timer);
    if (held) {
      const { onMove, onDrop, onTap } = held;
      held = null;
      // A fast drag may end before any move came.
      if (!isDrag && away(e) >= TAP_SLOP_PX) {
        isDrag = true;
        onMove(e.clientX - start.x, e.clientY - start.y);
      }
      (isDrag ? onDrop : onTap)();
      return;
    }
    if (isDrag) {
      drop();
      return;
    }
    const o = getOpts();
    if (o.enabled === false || isDone) return;
    if (away(e) < TAP_SLOP_PX) {
      if (hit !== null) (isBack ? o.onBack : o.onTap)?.(hit, e.pointerType);
    } else if (isSwiped(e, o)) swipe(e, TAP_SLOP_PX);
  };

  const cancel = (e: PointerEvent) => {
    if (e.pointerId !== active) return;
    active = null;
    clearTimeout(timer);
    if (held) {
      const { onCancel } = held;
      held = null;
      onCancel();
    } else if (isDrag) drop();
  };

  /** No menu, and no text selected from the last click to here. */
  const quiet = (e: Event) => {
    const { enabled, onBack } = getOpts();
    if (!onBack || enabled === false) return;
    if (e.type === "contextmenu" || (e as MouseEvent).shiftKey)
      e.preventDefault();
  };

  el.addEventListener("pointerdown", down as EventListener);
  el.addEventListener("pointermove", move as EventListener);
  el.addEventListener("pointerup", up as EventListener);
  el.addEventListener("pointercancel", cancel as EventListener);
  el.addEventListener("lostpointercapture", cancel as EventListener);
  el.addEventListener("contextmenu", quiet);
  el.addEventListener("mousedown", quiet);
  return () => {
    clearTimeout(timer);
    el.removeEventListener("contextmenu", quiet);
    el.removeEventListener("mousedown", quiet);
    el.removeEventListener("pointerdown", down as EventListener);
    el.removeEventListener("pointermove", move as EventListener);
    el.removeEventListener("pointerup", up as EventListener);
    el.removeEventListener("pointercancel", cancel as EventListener);
    el.removeEventListener("lostpointercapture", cancel as EventListener);
  };
}

/** Preact hook: attaches on mount, detaches on unmount; callbacks may change freely. */
export function useIsoPointer(
  rootRef: RefObject<Element>,
  opts: IsoPointerOptions,
): void {
  const latest = useRef(opts);
  latest.current = opts;
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    return attachIsoPointer(el, () => latest.current);
  }, [rootRef]);
}
