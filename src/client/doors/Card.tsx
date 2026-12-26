import { doorsOpened } from "../../core/doors.ts";
import { useT } from "../i18n";
import { useGame } from "../store/game.ts";
import { Icon } from "../ui/Icon";
import { DoorArt } from "./Art";
import { DOORS } from "./total.ts";
import "../daily/daily.css";
import "../home/modes.css";
import "./strings.ts";

/**
 * How far the player is, and the way to the next door. Before the first one:
 * what the doors are; after the last one: that more are on the way.
 */
export function DoorsCard() {
  const t = useT();
  const opened = doorsOpened(useGame().solves);
  const next = opened + 1;
  const done = opened >= DOORS;
  return (
    <a
      class="pick"
      href={opened > 0 && !done ? `/doors/${next}` : "/doors"}
      style={{ "--card-accent": "var(--navy)" }}
    >
      <DoorArt no={next} look={done ? "soon" : undefined} />
      <span class="pick__text">
        <span class="pick__name">
          {opened > 0
            ? t("doors.reached", { n: String(opened) })
            : t("doors.title")}
        </span>
        <span class="pick__label">
          {done
            ? t("doors.soon")
            : opened > 0
              ? t("doors.open", { n: String(next) })
              : t("doors.cardText")}
        </span>
      </span>
      <Icon name="next" size={16} class="pick__go" />
    </a>
  );
}

/** The same on Home, large: the next door, and two locked ones after it. */
export function DoorsMode() {
  const t = useT();
  const opened = doorsOpened(useGame().solves);
  const next = opened + 1;
  const done = opened >= DOORS;
  return (
    <a class="mode mode--doors" href={done ? "/doors" : `/doors/${next}`}>
      <span class="mode__art">
        <DoorArt no={next} look={done ? "soon" : undefined} />
        {[next + 1, next + 2].map(
          (no) => no <= DOORS && <DoorArt key={no} no={no} look="locked" />,
        )}
      </span>
      <span class="mode__name">
        {opened > 0
          ? t("doors.reached", { n: String(opened) })
          : t("doors.title")}
      </span>
      <span class="mode__text">
        {t(done ? "doors.soonText" : "doors.cardText")}
      </span>
      <span class="mode__go">
        {done ? t("doors.title") : t("doors.open", { n: String(next) })}
        <Icon name="next" size={14} />
      </span>
    </a>
  );
}
