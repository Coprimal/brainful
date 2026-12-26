import { useState } from "preact/hooks";
import { doorsOpened } from "../../core/doors.ts";
import { DoorsCard } from "../doors/Card";
import { useT } from "../i18n";
import { type ShareData, ShareSheet, systemShare } from "../level/Share";
import { useGame } from "../store/game.ts";
import { Icon } from "../ui/Icon";

/** The door the player has reached, to show and to share. */
export function DoorsPart() {
  const t = useT();
  const opened = doorsOpened(useGame().solves);
  const [sharing, setSharing] = useState<ShareData | null>(null);
  const share = async () => {
    const data = {
      text: t("doors.shareText", { n: String(opened) }),
      url: `${location.origin}/doors`,
    };
    if ((await systemShare(data)) === "none") setSharing(data);
  };
  return (
    <section class="profile__part">
      <h2 class="section-title">
        {t("doors.title")}
        {opened > 0 && (
          <button type="button" class="more" onClick={share}>
            <Icon name="share" size={14} />
            {t("level.share")}
          </button>
        )}
      </h2>
      <DoorsCard />
      {sharing && (
        <ShareSheet
          data={sharing}
          onShared={() => {}} // counts toward no badge
          onClose={() => setSharing(null)}
        />
      )}
    </section>
  );
}
