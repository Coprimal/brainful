import type { ComponentChildren } from "preact";
import { useState } from "preact/hooks";
import { useLocale } from "../i18n";
import "./admin-card.css";
import { Icon, type IconName } from "./Icon";

/** One part of /admin: a tile and a title, then the rest. */
export function AdminCard({
  icon,
  tone,
  title,
  note,
  children,
}: {
  icon: IconName;
  tone: "sky" | "sun" | "mint" | "navy";
  title: string;
  /** Under the title: what the part is, or that it is empty. */
  note?: ComponentChildren;
  children?: ComponentChildren;
}) {
  return (
    <section class={`acard acard--${tone}`}>
      <div class="acard__head">
        <span class="acard__icon">
          <Icon name={icon} size={20} />
        </span>
        <div class="acard__text">
          <h2 class="acard__title">{title}</h2>
          {note && <div class="note">{note}</div>}
        </div>
      </div>
      {children}
    </section>
  );
}

/** The tab each group was left at: also for the way back from a level. */
const left = new Map<string, number>();

/** Parts of a card that show one at a time, to pick as in the settings. */
export function AdminTabs({
  group,
  label,
  tabs,
  children,
}: {
  /** Its own name on the page. */
  group: string;
  label: string;
  /** `count`: how many are in it, once that is known; "!" when it is lost. */
  tabs: readonly { name: string; count?: number | "!" }[];
  /** What tab `i` shows. */
  children(i: number): ComponentChildren;
}) {
  const number = new Intl.NumberFormat(useLocale());
  const [on, setOn] = useState(left.get(group) ?? 0);
  return (
    <>
      {/* biome-ignore lint/a11y/useSemanticElements: a fieldset cannot be this flex row */}
      <div class="segments" role="group" aria-label={label}>
        {tabs.map(({ name, count }, i) => (
          <button
            key={name}
            type="button"
            class="segments__item"
            aria-pressed={i === on}
            onClick={() => {
              left.set(group, i);
              setOn(i);
            }}
          >
            {name}
            {count !== undefined && (
              <span class="acard__count" data-none={count === 0 || undefined}>
                {count === "!" ? count : number.format(count)}
              </span>
            )}
          </button>
        ))}
      </div>
      {children(on)}
    </>
  );
}
