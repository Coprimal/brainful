import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { Icon, type IconName } from "./Icon";
import "./ui.css";

export type MenuItem = {
  key: string;
  text: string;
  icon?: IconName;
  /** Set on every item of a menu that picks one of them. */
  checked?: boolean;
  lang?: string;
  onPick(): void;
};

/** A button opening a small list (WAI-ARIA menu button pattern). */
export function Menu({
  icon,
  text,
  face,
  variant = "ghost",
  label,
  tip,
  disabled,
  busy,
  items,
}: {
  icon?: IconName;
  /** Short text next to the icon, or alone. */
  text?: string;
  /** In place of the icon and the text, such as an avatar. */
  face?: ComponentChildren;
  variant?: "ghost" | "secondary";
  label: string;
  tip?: string;
  disabled?: boolean;
  busy?: boolean;
  items: MenuItem[];
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const focusFirst = useRef(0);

  const focusItem = (i: number) => {
    const n = items.length;
    buttons.current[(i + n) % n]?.focus();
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
    items.findIndex((item) => item.checked),
  );

  const onTriggerKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      openWith(e.key === "ArrowUp" ? items.length - 1 : current);
    }
  };

  const onMenuKey = (e: KeyboardEvent) => {
    const at = items.findIndex(
      (_, i) => buttons.current[i] === document.activeElement,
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
      focusItem(items.length - 1);
    }
  };

  const mark = ({ checked, icon }: MenuItem): ComponentChildren => {
    const name = checked === undefined ? icon : checked && "check";
    return name && <Icon name={name} size={16} />;
  };

  return (
    <div class="menu" ref={root}>
      <button
        ref={trigger}
        type="button"
        class={`btn btn--sm btn--${variant} ${text ? (icon ? "menu__trigger" : "") : "btn--icon"}`}
        aria-label={text && text !== label ? `${label}: ${text}` : label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-busy={busy}
        data-tip={open ? undefined : tip}
        disabled={disabled}
        onClick={() => (open ? close(false) : openWith(current))}
        onKeyDown={onTriggerKey}
      >
        {face ?? (
          <>
            {icon && <Icon name={icon} size={16} />}
            {text}
          </>
        )}
      </button>
      {open && (
        <div
          class="menu__panel"
          role="menu"
          aria-label={label}
          onKeyDown={onMenuKey}
        >
          {items.map((item, i) => (
            <button
              key={item.key}
              ref={(el) => {
                buttons.current[i] = el;
              }}
              type="button"
              {...(item.checked === undefined
                ? { role: "menuitem" }
                : { role: "menuitemradio", "aria-checked": item.checked })}
              tabIndex={-1}
              lang={item.lang}
              class="menu__item"
              onClick={() => {
                close(true); // first: a dialog gives the focus back to it
                item.onPick();
              }}
            >
              <span class="menu__check">{mark(item)}</span>
              {item.text}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
