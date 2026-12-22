import type { RefObject } from "preact";
import { useEffect } from "preact/hooks";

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
      if (at.closest("input, select, textarea, [contenteditable], [role=menu]"))
        return;
      if (document.querySelector("[aria-modal]")) return;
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
