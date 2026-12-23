import type { ComponentChildren } from "preact";
import { useRef, useState } from "preact/hooks";
import type { Locale } from "../i18n";
import type { DemoText } from "./script";
import "./help.css";

/** A guide in tabs, one per mechanic, the basic one first. */
export function GuideTabs({
  id,
  names,
  locale,
  children,
}: {
  /** For the ids of the tabs: the type's name. */
  id: string;
  names: readonly DemoText[];
  locale: Locale;
  /** What tab `i` shows. */
  children(i: number): ComponentChildren;
}) {
  const [on, setOn] = useState(0);
  const tabs = useRef<HTMLDivElement>(null);
  /** The arrow keys go through the tabs, around the ends. */
  const onKeyDown = (e: KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!by || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    const next = (on + by + names.length) % names.length;
    setOn(next);
    tabs.current?.querySelectorAll("button")[next]?.focus();
  };
  return (
    <>
      <div
        ref={tabs}
        class="guide-tabs"
        role="tablist"
        aria-labelledby="help-title"
        onKeyDown={onKeyDown}
      >
        {names.map((name, i) => (
          <button
            key={name.en}
            type="button"
            role="tab"
            id={`${id}-tab-${i}`}
            aria-selected={i === on}
            aria-controls={`${id}-lesson`}
            tabIndex={i === on ? 0 : -1}
            onClick={() => setOn(i)}
          >
            {name[locale]}
          </button>
        ))}
      </div>
      <div
        id={`${id}-lesson`}
        class="guide-lesson"
        role="tabpanel"
        aria-labelledby={`${id}-tab-${on}`}
      >
        {children(on)}
      </div>
    </>
  );
}
