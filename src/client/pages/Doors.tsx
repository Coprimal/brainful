import { DOOR_HINTS, doorsOpened } from "../../core/doors.ts";
import { DoorArt } from "../doors/Art";
import { useT } from "../i18n";
import { useGame } from "../store/game.ts";
import { TabTitle } from "../ui/TabTitle";
import "../doors/strings.ts";

/**
 * /doors: what the doors are, and the way to the next one. After the last one
 * too, as only the server knows how many there are: its page then says so.
 */
export function Doors() {
  const t = useT();
  const opened = doorsOpened(useGame().solves);
  const no = opened + 1;
  return (
    <section class="page-body doors">
      <TabTitle text={t("doors.title")} />
      <h1 class="page-title">{t("doors.title")}</h1>
      <p>{t("doors.text")}</p>
      <a class="doors__go" href={`/doors/${no}`}>
        <DoorArt no={no} />
        <span class="btn btn--primary btn--md">
          {t("doors.open", { n: String(no) })}
        </span>
      </a>
      <p>{t("doors.opened", { n: String(opened) })}</p>
      <p class="note">{t("doors.hints", { n: String(DOOR_HINTS) })}</p>
    </section>
  );
}
