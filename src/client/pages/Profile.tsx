import { THEMES, type Theme } from "../../core/economy/rules.ts";
import { streakNow } from "../account/PlayerBar";
import { openSettings } from "../account/Settings";
import { openSignIn } from "../account/SignIn";
import { previewTheme, useAdmin, useBoardTheme } from "../admin.ts";
import { Avatar } from "../avatar/Avatar";
import { Badges } from "../badges/Badges";
import { addMessages, useT } from "../i18n";
import "../shop/strings.ts";
import { game, useGame, useMe } from "../store/game.ts";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { toast } from "../ui/Toast";

addMessages({
  en: {
    "profile.guest": "Guest",
    "profile.guestText":
      "Your progress is kept in this browser only. Sign in to keep it for good and to be on the leaderboards.",
    "profile.stars": "Stars",
    "profile.streak": "Day streak",
    "profile.best": "Best streak",
    "profile.solved": "Levels solved",
    "profile.themes": "Board theme",
  },
  vi: {
    "profile.guest": "Khách",
    "profile.guestText":
      "Tiến độ chỉ được lưu trong trình duyệt này. Đăng nhập để giữ lâu dài và có tên trên bảng xếp hạng.",
    "profile.stars": "Sao",
    "profile.streak": "Chuỗi ngày",
    "profile.best": "Chuỗi dài nhất",
    "profile.solved": "Màn đã giải",
    "profile.themes": "Chủ đề bàn chơi",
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
      {me ? (
        <div class="profile__head">
          <Avatar id={me.avatar} size={48} />
          <h1 class="page-title">{me.nickname}</h1>
          <Button
            variant="secondary"
            icon="settings"
            onClick={() => openSettings()}
          >
            {t("settings.title")}
          </Button>
        </div>
      ) : (
        <>
          <h1 class="page-title">{t("profile.guest")}</h1>
          <div class="profile__guest">
            <p>{t("profile.guestText")}</p>
            <Button onClick={openSignIn}>{t("signIn.button")}</Button>
          </div>
        </>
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
      <Themes />
      <Badges />
    </section>
  );
}

const failed = (t: ReturnType<typeof useT>) => () => toast(t("common.failed"));

/** The board themes the player owns; nothing without one. Admin sees all. */
function Themes() {
  const t = useT();
  const admin = useAdmin();
  const { ledger, theme: over } = useGame();
  const theme = useBoardTheme();
  const owned = THEMES.filter((id) =>
    ledger.some((e) => e.id === `theme:${id}`),
  );
  if (!admin && owned.length === 0) return null;
  const choose = (id: Theme | null) => {
    const own = id === null || owned.includes(id);
    previewTheme(own ? null : { theme: id, over });
    if (own) game.setTheme(id).catch(failed(t));
  };
  return (
    <section class="profile__part">
      <h2 class="section-title">{t("profile.themes")}</h2>
      <div class="themes">
        {[null, ...(admin ? THEMES : owned)].map((id) => (
          <button
            key={id}
            type="button"
            class="themes__item"
            aria-pressed={theme === id}
            onClick={() => choose(id)}
          >
            <span
              class="themes__swatch"
              data-board-theme={id ?? undefined}
              aria-hidden="true"
            >
              <i />
              <i />
              <i />
            </span>
            {t(`theme.${id ?? "default"}`)}
          </button>
        ))}
      </div>
    </section>
  );
}
