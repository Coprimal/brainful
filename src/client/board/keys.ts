import { useRef, useState } from "preact/hooks";
import type { Cell } from "./pointer.ts";

const ARROWS: Record<string, Cell> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

/**
 * Marks a board as played by keys (`data-kbd`), so it shows the cell they are
 * on. Tab only passes by: it shows nothing.
 */
export function markKeys(board: Element | null, key: string) {
  if (key !== "Shift") board?.toggleAttribute("data-kbd", key !== "Tab");
}

/** Next focused cell for an arrow key, clamped to the grid; null for other keys. */
export function moveFocus(
  from: Cell,
  key: string,
  cols: number,
  rows: number,
): Cell | null {
  if (!Object.hasOwn(ARROWS, key)) return null;
  const d = ARROWS[key];
  return {
    x: Math.min(cols - 1, Math.max(0, from.x + d.x)),
    y: Math.min(rows - 1, Math.max(0, from.y + d.y)),
  };
}

export type BoardKeysOptions = {
  cols: number;
  rows: number;
  /** The focused cell, on a board that has a selection of its own. */
  at?: Cell | null;
  /** Screen-reader label of a cell, e.g. "row 2, column 3, clue 5". */
  label: (x: number, y: number) => string;
  onActivate?: (cell: Cell) => void;
  onUndo?: () => void;
  onCancel?: () => void;
};

/** Roving focus over cells. Spread cellProps(x, y) on each cell, onKeyDown on the root. */
export function useBoardKeys(opts: BoardKeysOptions) {
  const [own, setFocus] = useState<Cell>({ x: 0, y: 0 });
  // On the board, also after an editor made it smaller.
  const focus = opts.at ?? {
    x: Math.min(own.x, opts.cols - 1),
    y: Math.min(own.y, opts.rows - 1),
  };
  const latest = useRef(opts);
  latest.current = opts;
  const current = useRef(focus);
  current.current = focus;

  const cellProps = (x: number, y: number) => ({
    // lowercase: these are SVG attributes, which are case-sensitive.
    role: "button" as const,
    tabindex: focus.x === x && focus.y === y ? 0 : -1,
    "aria-label": opts.label(x, y),
    "data-x": x,
    "data-y": y,
    // Against the cell remembered, which may be off a board made smaller.
    onFocus: () => setFocus((f) => (f.x === x && f.y === y ? f : { x, y })),
  });

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const o = latest.current;
    const from = current.current;
    const next = moveFocus(from, e.key, o.cols, o.rows);
    if (next) {
      e.preventDefault();
      setFocus(next);
      const root = e.currentTarget as Element | null;
      root
        ?.querySelector<SVGElement>(`[data-x="${next.x}"][data-y="${next.y}"]`)
        ?.focus();
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      o.onActivate?.(from);
    } else if (e.key === "Backspace") {
      e.preventDefault();
      o.onUndo?.();
    } else if (e.key === "Escape") {
      o.onCancel?.();
    }
  };

  return { cellProps, onKeyDown, focus };
}
