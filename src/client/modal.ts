import type { RefObject } from "preact";
import { useEffect, useLayoutEffect, useRef } from "preact/hooks";

// The modal rules shared by every dialog: the page stops scrolling, the focus
// moves into the dialog and stays inside (Tab and Shift+Tab wrap), Esc calls
// `onClose`, the focus returns to the opener on close, and keys never reach
// the page underneath. Closing plays the exit (the dialog shrinks a little
// and fades, the scrim fades) before `onClose` unmounts it: Esc does it, and
// the dialog's own buttons and backdrop call the returned `close`.

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

/** The exit's length in ms, read from the dialog's own animation (0 under reduced motion). */
function exitMs(el: Element): number {
  const d = getComputedStyle(el).animationDuration.split(",")[0]?.trim() ?? "";
  const n = Number.parseFloat(d);
  if (!Number.isFinite(n)) return 0;
  return d.endsWith("ms") ? n : n * 1000;
}

/**
 * `ref` = the dialog element (`tabIndex={-1}`); call once per dialog. Returns
 * `close`: plays the exit, then calls `onClose` (once, however often it is called).
 */
export function useModal(
  ref: RefObject<HTMLElement | null>,
  onClose: () => void,
): () => void {
  // Layout-effect cleanups run before passive ones, so the focusin trap is
  // still attached when the opener is refocused: this flag disarms it first.
  const closing = useRef(false);
  useLayoutEffect(() => {
    const opener = document.activeElement;
    const root = document.documentElement;
    const overflow = root.style.overflow;
    root.style.overflow = "hidden";
    ref.current?.focus();
    return () => {
      closing.current = true;
      root.style.overflow = overflow;
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);

  // Document listeners: they also catch keys and focus that left the dialog
  // (a click on the backdrop focuses the body).
  const close = useRef(onClose);
  close.current = onClose;
  const leaving = useRef(false);
  const exit = useRef(() => {
    if (leaving.current) return;
    leaving.current = true;
    const dialog = ref.current;
    const backdrop = dialog?.parentElement;
    if (!dialog) {
      close.current();
      return;
    }
    dialog.classList.add("is-closing");
    backdrop?.classList.add("is-closing");
    const ms = exitMs(dialog);
    if (ms <= 0) close.current();
    else setTimeout(() => close.current(), ms);
  });
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const onKey = (e: KeyboardEvent) => {
      const at = document.activeElement;
      const inside = at instanceof Node && dialog.contains(at);
      if (e.key === "Escape") {
        e.preventDefault();
        exit.current();
      } else if (e.key === "Tab") {
        const items = [
          ...dialog.querySelectorAll<HTMLElement>(FOCUSABLE),
        ].filter((el) => el.offsetParent !== null);
        if (items.length === 0) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && (!inside || at === first || at === dialog)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && (!inside || at === last)) {
          e.preventDefault();
          first.focus();
        }
      } else if (!inside) {
        e.stopPropagation(); // the focus is on the body: not for the page
      }
    };
    const onFocus = (e: FocusEvent) => {
      if (closing.current) return;
      if (e.target instanceof Node && !dialog.contains(e.target)) {
        dialog.focus();
      }
    };
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("focusin", onFocus);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("focusin", onFocus);
    };
  }, []);

  return exit.current;
}
