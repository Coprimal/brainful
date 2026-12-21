import { useId, useLayoutEffect, useRef, useState } from "preact/hooks";
import type { Locale } from "../i18n";
import { Icon } from "../ui/Icon";
import type { KeyRow } from "./script";

// The keyboard help of "How to play": a small link-like button that opens a
// popover with the type's keys, placed just above the button (below when
// there is no room), inside the dialog so the dialog's focus trap and Esc
// rules still hold. Esc, a click outside or the button again closes it; Esc
// closes only the popover, never the dialog behind it.

export function KeysPopover({
  rows,
  label,
  note,
  locale,
}: {
  rows: readonly KeyRow[];
  label: string;
  /** The first line inside the popover: focus the board before the keys. */
  note: string;
  locale: Locale;
}) {
  const [open, setOpen] = useState(false);
  const [below, setBelow] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const id = useId();

  useLayoutEffect(() => {
    if (!open) return;
    const b = button.current;
    const p = pop.current;
    // Above the button when the dialog has room there, else below it.
    if (b && p) {
      const room = b.getBoundingClientRect().top;
      const top = b.closest(".dialog")?.getBoundingClientRect().top ?? 0;
      setBelow(room - top < p.offsetHeight + 8);
    }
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

  return (
    <div class="help-keys">
      <button
        ref={button}
        type="button"
        class="help-keys__toggle"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
      >
        <Icon name="keyboard" size={14} />
        {label}
      </button>
      {open && (
        <div
          ref={pop}
          id={id}
          class={`help-keys__pop${below ? " is-below" : ""}`}
        >
          <p class="help-keys__note">{note}</p>
          <ul class="help-keys__list">
            {rows.map((row) => (
              <li key={row.keys.join(" ")} class="help-keys__row">
                <span class="help-keys__caps">
                  {row.keys.map((k) => (
                    <kbd key={k} class="kbd">
                      {k}
                    </kbd>
                  ))}
                </span>
                <span>{row.text[locale]}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
