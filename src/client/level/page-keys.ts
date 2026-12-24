import type { RefObject } from "preact";
import { useEffect, useRef } from "preact/hooks";

/**
 * Keys that play the board wherever the focus is. Enter, Space, Tab and Esc
 * are left out: they belong to the button or link that has the focus.
 */
export function isBoardKey(
  e: Pick<KeyboardEvent, "key" | "altKey" | "ctrlKey" | "metaKey">,
): boolean {
  if (e.altKey || e.ctrlKey || e.metaKey || e.key === " ") return false;
  return (
    e.key.length === 1 ||
    e.key.startsWith("Arrow") ||
    e.key === "Backspace" ||
    e.key === "Delete"
  );
}

/** Cmd+Z or Ctrl+Z. With Shift it would be Redo, which a play has not. */
export function isUndoKey(
  e: Pick<KeyboardEvent, "key" | "altKey" | "ctrlKey" | "metaKey" | "shiftKey">,
): boolean {
  if (e.altKey || e.shiftKey || !(e.ctrlKey || e.metaKey)) return false;
  return e.key.toLowerCase() === "z";
}

/** The place has keys of its own: a text field, a menu or an open dialog. */
const keepsKeys = (at: Element) =>
  !!at.closest("input, select, textarea, [contenteditable], [role=menu]") ||
  !!document.querySelector("[aria-modal]");

/**
 * No click on the board is needed first: a key that nothing else used is
 * handed to the board's own handler, at the place Tab would land on.
 */
export function usePageKeys(
  board: RefObject<HTMLElement | null>,
  enabled: boolean,
) {
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || !isBoardKey(e)) return;
      const at = e.target instanceof Element ? e.target : document.body;
      if (keepsKeys(at)) return;
      const spot = board.current?.querySelector('[tabindex="0"]');
      // Focus on the board already: it had the key and did not want it.
      if (!spot || (spot.closest(".bf-grid") ?? spot).contains(at)) return;
      const copy = new KeyboardEvent("keydown", {
        key: e.key,
        code: e.code,
        shiftKey: e.shiftKey,
        repeat: e.repeat,
        bubbles: true,
        cancelable: true,
      });
      // The copy reaches this listener too, and stops at the check above.
      if (!spot.dispatchEvent(copy)) e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [board, enabled]);
}

/** Cmd+Z or Ctrl+Z calls `onUndo`, wherever the focus is. */
export function useUndoKey(onUndo: () => void, enabled: boolean) {
  const undo = useRef(onUndo);
  undo.current = onUndo;
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || !isUndoKey(e)) return;
      if (keepsKeys(e.target instanceof Element ? e.target : document.body))
        return;
      // With nothing to undo too: Safari would open a closed tab again.
      e.preventDefault();
      undo.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enabled]);
}
