import { useLocation } from "preact-iso";
import { utcDay } from "../../core/day.ts";
import { freezeDays, streakOf } from "../../core/economy/streak.ts";
import { adminLogout, isLocalAdmin, useAdmin } from "../admin.ts";
import { addMessages, useT } from "../i18n";
import { type GameState, useGame, useMe } from "../store/game.ts";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { Menu } from "../ui/Menu";
import { toast } from "../ui/Toast";
import { openSignIn } from "./SignIn";

addMessages({
  en: {
    "player.profile": "Profile",
    "player.stars": "{n} stars",
    "player.streak": "{n}-day streak",
    "player.adminPage": "Admin page",
    "player.styleguide": "Styleguide",
    "player.signIn": "Sign in as a player",
    "player.adminOut": "Leave admin mode",
  },
  vi: {
    "player.profile": "Hồ sơ",
    "player.stars": "{n} sao",
    "player.streak": "Chuỗi {n} ngày",
    "player.adminPage": "Trang admin",
    "player.styleguide": "Styleguide",
    "player.signIn": "Đăng nhập như người chơi",
    "player.adminOut": "Thoát chế độ admin",
  },
});

/** The streak as of now. */
export const streakNow = ({ daySolves, ledger }: GameState) =>
  streakOf(Object.keys(daySolves), freezeDays(ledger), utcDay(Date.now()));

/** The top bar's stars, the streak once there is one, and who is playing: a guest in admin mode gets the admin's menu. */
export function PlayerBar() {
  const t = useT();
  const me = useMe();
  const admin = useAdmin();
  const game = useGame();
  const { current } = streakNow(game);
  const stars = String(game.balance);
  const streak = String(current);
  return (
    <div class="player">
      <a class="player__link" href="/profile">
        <span
          class="player__stat player__stars"
          data-tip={t("player.stars", { n: stars })}
        >
          <Icon
            name="star"
            size={18}
            filled
            class="stat__star"
            title={t("player.stars", { n: stars })}
          />
          <span aria-hidden="true">{stars}</span>
        </span>
        {current > 0 && (
          <span
            class="player__stat"
            data-tip={t("player.streak", { n: streak })}
          >
            <Icon
              name="flame"
              size={22}
              filled
              class="stat__flame"
              title={t("player.streak", { n: streak })}
            />
            <span aria-hidden="true">{streak}</span>
          </span>
        )}
        {me && (
          <span class="player__avatar" aria-hidden="true">
            {[...me.nickname][0]?.toUpperCase()}
          </span>
        )}
        <span class="sr-only">
          {t("player.profile")} {me?.nickname}
        </span>
      </a>
      {!me && admin && <AdminMenu />}
      {!me && !admin && (
        <Button
          variant="secondary"
          size="sm"
          icon="user"
          class="player__sign-in"
          onClick={openSignIn}
        >
          <span>{t("signIn.button")}</span>
        </Button>
      )}
    </div>
  );
}

function AdminMenu() {
  const t = useT();
  const { route } = useLocation();
  const leave = async () => {
    if (!(await adminLogout())) toast(t("common.failed"));
  };
  return (
    <Menu
      text="Admin"
      label="Admin"
      variant="secondary"
      items={[
        {
          key: "page",
          icon: "flag",
          text: t("player.adminPage"),
          onPick: () => route("/admin"),
        },
        {
          key: "styleguide",
          icon: "slide",
          text: t("player.styleguide"),
          onPick: () => route("/styleguide"),
        },
        {
          key: "player",
          icon: "user",
          text: t("player.signIn"),
          onPick: openSignIn,
        },
        ...(isLocalAdmin()
          ? []
          : [
              {
                key: "leave",
                icon: "sign-out" as const,
                text: t("player.adminOut"),
                onPick: leave,
              },
            ]),
      ]}
    />
  );
}
