import type { ComponentChildren } from "preact";
import { useLocale } from "../i18n";
import "./admin-card.css";
import { Icon, type IconName } from "./Icon";

/** One part of /admin: a tile and a title, how many there are, then the rest. */
export function AdminCard({
  icon,
  tone,
  title,
  count,
  note,
  children,
}: {
  icon: IconName;
  tone: "sky" | "sun" | "mint" | "coral" | "navy";
  title: string;
  /** How many wait in it; none is said by the `note`. */
  count?: number;
  /** Under the title: what the part is, or that it is empty. */
  note?: ComponentChildren;
  children?: ComponentChildren;
}) {
  const locale = useLocale();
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
        {count !== undefined && count > 0 && (
          <span class="acard__count">
            {new Intl.NumberFormat(locale).format(count)}
          </span>
        )}
      </div>
      {children}
    </section>
  );
}
