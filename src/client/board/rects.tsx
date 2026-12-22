import type { RefObject } from "preact";
import { useRef, useState } from "preact/hooks";
import { type Cell, type Rect, rectOf } from "../../core/rect.ts";
import { tick } from "./haptic.ts";
import { useBoardKeys } from "./keys.ts";
import { useBoardPointer } from "./pointer.ts";
import "./rects.css";

// Drawing a rectangle on a Grid from two opposite corners, for the types that
// play this way: a drag from one to the other, or Space or Enter on each. The
// type says what a rectangle and a tap do.

/** The rectangle being drawn: corners a and b; `n` keys one gesture. */
export type Live = { a: Cell; b: Cell; n: number };
/** A pointer gesture; `moved` once it entered another cell (else a tap). */
type Press = Live & { moved: boolean };

export type RectDrawOptions = {
  cols: number;
  rows: number;
  /** Room around the grid, when the Grid has its own `pad`. */
  pad?: number;
  /** When false nothing reacts (review). */
  enabled: boolean;
  /** Whether a rectangle can be drawn now (not once solved). */
  open: () => boolean;
  /** A press on such a cell shows no outline until it drags on. */
  waits?: (c: Cell) => boolean;
  /** A new gesture has begun. */
  onStart?: () => void;
  /** A rectangle is drawn. */
  onRect: (r: Rect) => void;
  /** A press that never left its cell. */
  onTap: (c: Cell) => void;
  /** Backspace. */
  onUndo?: () => void;
  /** Screen-reader label of a cell; `first`: it is the keyboard's first corner. */
  label: (x: number, y: number, first: boolean) => string;
};

/**
 * Pointer and keyboard drawing. Spread cellProps(x, y) on each cell, put
 * onKeyDown on the root, and draw `live` with LiveRect. `drop` forgets the
 * rectangle being drawn.
 */
export function useRectDraw(rootRef: RefObject<Element>, o: RectDrawOptions) {
  // A pointer drag's outline, and the keyboard's first corner.
  const [drag, setDrag] = useState<Live | null>(null);
  const [anchor, setAnchorState] = useState<Cell | null>(null);
  const anchorRef = useRef<Cell | null>(null);
  const press = useRef<Press | null>(null);
  const gestures = useRef(0);

  const setAnchor = (c: Cell | null) => {
    anchorRef.current = c;
    setAnchorState(c);
  };
  const drop = () => {
    press.current = null;
    setDrag(null);
    setAnchor(null);
  };

  useBoardPointer(rootRef, {
    cols: o.cols,
    rows: o.rows,
    pad: o.pad,
    enabled: o.enabled,
    onDown: (c) => {
      drop();
      // The roving focus follows, so the arrows go on from the pressed cell.
      rootRef.current
        ?.querySelector<SVGElement>(`[data-x="${c.x}"][data-y="${c.y}"]`)
        ?.focus({ preventScroll: true });
      if (!o.open()) return;
      o.onStart?.();
      const live = { a: c, b: c, n: ++gestures.current };
      press.current = { ...live, moved: false };
      if (!o.waits?.(c)) setDrag(live);
    },
    onEnter: (c, kind) => {
      const p = press.current;
      if (!p) return;
      p.b = c;
      p.moved = true;
      setDrag({ a: p.a, b: c, n: p.n });
      tick(kind);
    },
    onUp: () => {
      const p = press.current;
      press.current = null;
      setDrag(null);
      if (!p) return;
      if (p.moved) o.onRect(rectOf(p.a, p.b));
      else o.onTap(p.a);
    },
  });

  const keys = useBoardKeys({
    cols: o.cols,
    rows: o.rows,
    label: (x, y) => o.label(x, y, anchor?.x === x && anchor.y === y),
    onUndo: o.onUndo,
    // Space or Enter: the first corner, then the second draws the rectangle.
    onActivate: (c) => {
      if (!o.open()) return;
      const a = anchorRef.current;
      if (!a) {
        o.onStart?.();
        setAnchor(c);
        return;
      }
      setAnchor(null);
      o.onRect(rectOf(a, c));
    },
  });

  const onKeyDown = (e: KeyboardEvent) => {
    if (!o.enabled || e.altKey || e.ctrlKey || e.metaKey) return;
    if (!(e.target as Element | null)?.closest?.(".bf-grid")) return;
    if (e.key === "Escape") {
      if (!anchorRef.current) return;
      e.preventDefault();
      e.stopPropagation();
      setAnchor(null);
      return;
    }
    keys.onKeyDown(e);
  };

  // The pointer's rectangle, else the keyboard's from its first corner to the
  // focused cell.
  const live: Live | null =
    drag ?? (anchor && o.enabled ? { a: anchor, b: keys.focus, n: -1 } : null);

  return {
    live,
    drop,
    focus: keys.focus,
    onKeyDown,
    cellProps: (x: number, y: number) => ({
      ...keys.cellProps(x, y),
      "data-anchor": anchor?.x === x && anchor.y === y ? "" : undefined,
    }),
  };
}

/** The outline of the rectangle being drawn, in cell units. */
export function LiveRect({ live }: { live: Live }) {
  const r = rectOf(live.a, live.b);
  return (
    <rect
      key={live.n}
      class="bf-live"
      width={1}
      height={1}
      vector-effect="non-scaling-stroke"
      style={{
        transform: `translate(${r.x}px, ${r.y}px) scale(${r.w}, ${r.h})`,
      }}
    />
  );
}
