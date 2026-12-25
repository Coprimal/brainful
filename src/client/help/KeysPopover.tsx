import { useId } from "preact/hooks";
import type { Locale } from "../i18n";
import { Icon } from "../ui/Icon";
import type { KeyRow } from "./script";
import { usePopover } from "./usePopover";

// The keyboard help of "How to play": an icon button in the dialog's footer,
// with our own tooltip, that opens a popover with the type's keys just above it.

export function KeysPopover({
  rows,
  label,
  locale,
}: {
  rows: readonly KeyRow[];
  label: string;
  locale: Locale;
}) {
  const { open, toggle, button, pop } = usePopover();
  const id = useId();

  return (
    <div class="help-keys">
      <button
        ref={button}
        type="button"
        class="btn btn--icon btn--sm btn--secondary"
        aria-label={label}
        aria-expanded={open}
        aria-controls={id}
        onClick={toggle}
      >
        <Icon name="keyboard" size={16} />
      </button>
      {!open && (
        <span class="help-keys__tip" aria-hidden="true">
          {label}
        </span>
      )}
      {open && (
        <div ref={pop} id={id} class="help-pop">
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
