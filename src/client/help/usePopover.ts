import { useEffect, useRef, useState } from "preact/hooks";

/**
 * A small popover inside "How to play", so the dialog's focus trap still
 * holds. Esc, a click outside or the button again closes it; Esc closes only
 * the popover, never the dialog behind it.
 */
export function usePopover() {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Capture phase: the dialog's own Esc (which closes it) never sees it.
      e.preventDefault();
      e.stopImmediatePropagation();
      setOpen(false);
      button.current?.focus();
    };
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node | null;
      if (t && (pop.current?.contains(t) || button.current?.contains(t)))
        return;
      setOpen(false);
    };
    window.addEventListener("keydown", onKey, true);
    document.addEventListener("pointerdown", onDown, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      document.removeEventListener("pointerdown", onDown, true);
    };
  }, [open]);

  return { open, toggle: () => setOpen((o) => !o), button, pop };
}
