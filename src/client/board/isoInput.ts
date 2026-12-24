import type { RefObject } from "preact";
import { useEffect, useRef } from "preact/hooks";
import { type Dir, type Point, screenDir, type View } from "../../core/iso.ts";
import { TAP_SLOP_PX } from "./pointer.ts";

// Touch and mouse on a 3D board: a tap on a face, or a swipe as a direction of
// the grid. The flat boards' pointer code needs a flat grid.

/** A finger that went this far has shown its direction (px). */
const SWIPE_PX = 14;

export type IsoPointerOptions = {
  /** When false every event is ignored. */
  enabled?: boolean;
  /** At the angle the board turns to, for a swipe. */
  view: View;
  /** What is drawn under a client point now. */
  pick: (x: number, y: number) => string | null;
  onTap?: (id: string, pointerType: string) => void;
  /** One step as soon as the direction is clear, one for each swipe. */
  onSwipe?: (dir: Dir, pointerType: string) => void;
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

  const swipe = (e: PointerEvent, min: number) => {
    const { view, onSwipe } = getOpts();
    const [dx, dy] = [e.clientX - start.x, e.clientY - start.y];
    const dir = screenDir(view, dx, dy, min);
    if (!dir) return;
    isDone = true;
    onSwipe?.(dir, e.pointerType);
  };

  const down = (e: PointerEvent) => {
    const o = getOpts();
    if (o.enabled === false || !e.isPrimary) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    active = e.pointerId;
    start = { x: e.clientX, y: e.clientY };
    hit = o.pick(e.clientX, e.clientY);
    isDone = false;
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      // script-dispatched pointers have no active id; events still arrive.
    }
  };

  const move = (e: PointerEvent) => {
    if (e.pointerId !== active || isDone || getOpts().enabled === false) return;
    if (getOpts().onSwipe) swipe(e, SWIPE_PX);
  };

  const up = (e: PointerEvent) => {
    if (e.pointerId !== active) return;
    active = null;
    const { enabled, onTap, onSwipe } = getOpts();
    if (enabled === false || isDone) return;
    const far = Math.hypot(e.clientX - start.x, e.clientY - start.y);
    if (far < TAP_SLOP_PX) {
      if (hit !== null) onTap?.(hit, e.pointerType);
    } else if (onSwipe) swipe(e, TAP_SLOP_PX);
  };

  const cancel = (e: PointerEvent) => {
    if (e.pointerId === active) active = null;
  };

  el.addEventListener("pointerdown", down as EventListener);
  el.addEventListener("pointermove", move as EventListener);
  el.addEventListener("pointerup", up as EventListener);
  el.addEventListener("pointercancel", cancel as EventListener);
  el.addEventListener("lostpointercapture", cancel as EventListener);
  return () => {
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
