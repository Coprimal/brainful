import { useEffect, useRef, useState } from "preact/hooks";
import { LOCALE_LIST, setLocale, useLocale, useT } from "../i18n";
import { Icon } from "./Icon";
import "./ui.css";

/** A globe button opening a small list of languages (WAI-ARIA menu button pattern). */
export function LanguageMenu() {
  const t = useT();
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const focusFirst = useRef(0);

  const focusItem = (i: number) => {
    const n = LOCALE_LIST.length;
    items.current[(i + n) % n]?.focus();
  };
  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) trigger.current?.focus();
  };

  useEffect(() => {
    if (open) focusItem(focusFirst.current);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  const openWith = (index: number) => {
    focusFirst.current = index;
    setOpen(true);
  };
  const current = Math.max(
    0,
    LOCALE_LIST.findIndex((l) => l.code === locale),
  );

  const onTriggerKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      openWith(e.key === "ArrowUp" ? LOCALE_LIST.length - 1 : current);
    }
  };

  const onMenuKey = (e: KeyboardEvent) => {
    const at = LOCALE_LIST.findIndex(
      (_, i) => items.current[i] === document.activeElement,
    );
    if (e.key === "Escape") {
      e.preventDefault();
      close(true);
    } else if (e.key === "Tab") {
      setOpen(false);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      focusItem(at + 1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      focusItem(at - 1);
    } else if (e.key === "Home") {
      e.preventDefault();
      focusItem(0);
    } else if (e.key === "End") {
      e.preventDefault();
      focusItem(LOCALE_LIST.length - 1);
    }
  };

  return (
    <div class="menu" ref={root}>
      <button
        ref={trigger}
        type="button"
        class="btn btn--icon btn--sm btn--ghost"
        aria-label={t("nav.language")}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => (open ? close(false) : openWith(current))}
        onKeyDown={onTriggerKey}
      >
        <Icon name="globe" size={16} />
      </button>
      {open && (
        <div
          class="menu__panel"
          role="menu"
          aria-label={t("nav.language")}
          onKeyDown={onMenuKey}
        >
          {LOCALE_LIST.map((l, i) => (
            <button
              key={l.code}
              ref={(el) => {
                items.current[i] = el;
              }}
              type="button"
              role="menuitemradio"
              aria-checked={l.code === locale}
              tabIndex={-1}
              lang={l.code}
              class="menu__item"
              onClick={() => {
                setLocale(l.code);
                close(true);
              }}
            >
              <span class="menu__check">
                {l.code === locale && <Icon name="check" size={16} />}
              </span>
              {l.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
