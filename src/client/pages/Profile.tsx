import { levelsSolved } from "../../core/doors.ts";
import { streakNow } from "../account/PlayerBar";
import { openSettings } from "../account/Settings";
import { openSignIn } from "../account/SignIn";
import { useAdminAnswer } from "../admin.ts";
import { Avatar } from "../avatar/Avatar";
import { Badges } from "../badges/Badges";
import { addMessages, useT } from "../i18n";
import { IqHistory } from "../iq/History";
import { Cover } from "../profile/Cover";
import { DoorsPart } from "../profile/DoorsPart";
import { StreakPart } from "../profile/StreakPart";
import { useGame, useMe } from "../store/game.ts";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { TabTitle } from "../ui/TabTitle";
import "../profile/profile.css";

addMessages({
  en: {
    "profile.guest": "Guest",
    "profile.guestText":
      "Your progress is kept in this browser only. Sign in to keep it for good and to be on the leaderboards.",
    "profile.adminText":
      "Admin mode is not a player account. Your progress is kept in this browser only.",
    "profile.stars": "Stars",
    "profile.streak": "Day streak",
    "profile.best": "Best streak",
    "profile.solved": "Levels solved",
  },
  vi: {
    "profile.guest": "Khách",
    "profile.guestText":
      "Tiến độ chỉ được lưu trong trình duyệt này. Đăng nhập để giữ lâu dài và có tên trên bảng xếp hạng.",
    "profile.adminText":
      "Chế độ admin không phải tài khoản người chơi. Tiến độ chỉ được lưu trong trình duyệt này.",
    "profile.stars": "Sao",
    "profile.streak": "Chuỗi ngày",
    "profile.best": "Dài nhất",
    "profile.solved": "Màn đã giải",
  },
});

/** /profile: who plays, and what they have. */
export function Profile() {
  const t = useT();
  const me = useMe();
  // Also while the worker is being asked: only a browser that was in admin mode asks, so "Guest" must not flash there.
  const admin = useAdminAnswer() !== false;
  const state = useGame();
  const streak = streakNow(state);
  const stats = [
    ["star", "profile.stars", state.balance],
    ["check", "profile.solved", levelsSolved(state.solves, me !== null)],
    ["flame", "profile.streak", streak.current],
    ["trophy", "profile.best", streak.best],
  ] as const;
  return (
    <section class="page-body profile">
      <TabTitle text={t("player.profile")} />
      <header class="hero">
        <Cover />
        <div class="profile__head hero__in">
          <span class="hero__face">
            <Avatar id={me?.avatar ?? ""} size={80} />
          </span>
          <h1 class="page-title">
            <bdi>{me?.nickname ?? (admin ? "Admin" : t("profile.guest"))}</bdi>
          </h1>
          <Button
            variant="secondary"
            icon="settings"
            onClick={() => openSettings(me ? "profile" : "preferences")}
          >
            {t("settings.title")}
          </Button>
        </div>
        {!me && (
          <div class="profile__guest hero__guest">
            <p>{t(admin ? "profile.adminText" : "profile.guestText")}</p>
            <Button onClick={openSignIn}>
              {t(admin ? "player.signIn" : "signIn.button")}
            </Button>
          </div>
        )}
      </header>
      <dl class="tiles">
        {stats.map(([icon, label, value]) => (
          <div key={label} class="tiles__item">
            <dt>{t(label)}</dt>
            <dd>{value}</dd>
            <span class={`tiles__icon tiles__icon--${icon}`}>
              <Icon name={icon} size={20} filled={icon !== "check"} />
            </span>
          </div>
        ))}
      </dl>
      <DoorsPart />
      <StreakPart streak={streak} days={state.daySolves} />
      <IqHistory />
      <Badges />
    </section>
  );
}
