import { streakNow } from "../account/PlayerBar";
import { openSettings } from "../account/Settings";
import { openSignIn } from "../account/SignIn";
import { Avatar } from "../avatar/Avatar";
import { Badges } from "../badges/Badges";
import { addMessages, useT } from "../i18n";
import { IqHistory } from "../iq/History";
import { useGame, useMe } from "../store/game.ts";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { TabTitle } from "../ui/TabTitle";

addMessages({
  en: {
    "profile.guest": "Guest",
    "profile.guestText":
      "Your progress is kept in this browser only. Sign in to keep it for good and to be on the leaderboards.",
    "profile.stars": "Stars",
    "profile.streak": "Day streak",
    "profile.best": "Best streak",
    "profile.solved": "Levels solved",
  },
  vi: {
    "profile.guest": "Khách",
    "profile.guestText":
      "Tiến độ chỉ được lưu trong trình duyệt này. Đăng nhập để giữ lâu dài và có tên trên bảng xếp hạng.",
    "profile.stars": "Sao",
    "profile.streak": "Chuỗi ngày",
    "profile.best": "Chuỗi dài nhất",
    "profile.solved": "Màn đã giải",
  },
});

/** /profile: who plays, and what they have. */
export function Profile() {
  const t = useT();
  const me = useMe();
  const state = useGame();
  const { current, best } = streakNow(state);
  const stats = [
    ["star", "profile.stars", state.balance],
    ["flame", "profile.streak", current],
    ["trophy", "profile.best", best],
    ["check", "profile.solved", Object.keys(state.solves).length],
  ] as const;
  return (
    <section class="page-body profile">
      <TabTitle text={t("player.profile")} />
      <div class="profile__head">
        {me && <Avatar id={me.avatar} size={48} />}
        <h1 class="page-title">{me ? me.nickname : t("profile.guest")}</h1>
        <Button
          variant="secondary"
          icon="settings"
          onClick={() => openSettings(me ? "profile" : "preferences")}
        >
          {t("settings.title")}
        </Button>
      </div>
      {!me && (
        <div class="profile__guest">
          <p>{t("profile.guestText")}</p>
          <Button onClick={openSignIn}>{t("signIn.button")}</Button>
        </div>
      )}
      <dl class="stats">
        {stats.map(([icon, label, value]) => (
          <div key={label} class="stats__item">
            <dt>
              <Icon name={icon} size={16} class={`stat__${icon}`} />
              {t(label)}
            </dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <IqHistory />
      <Badges />
    </section>
  );
}
