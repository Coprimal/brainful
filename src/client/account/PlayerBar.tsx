import { useLocation } from "preact-iso";
import { utcDay } from "../../core/day.ts";
import { freezeDays, streakOf } from "../../core/economy/streak.ts";
import { adminLogout, isLocalAdmin, useAdmin } from "../admin.ts";
import { Avatar } from "../avatar/Avatar";
import { addMessages, useT } from "../i18n";
import type { Me } from "../store/account.ts";
import { account, type GameState, useGame, useMe } from "../store/game.ts";
import { usePrefs } from "../store/prefs.ts";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { Menu, type MenuItem } from "../ui/Menu";
import { toast } from "../ui/Toast";
import { openSettings } from "./Settings";
import { openSignIn } from "./SignIn";

addMessages({
  en: {
    "player.profile": "Profile",
    "player.account": "Account of {name}",
    "player.signOut": "Sign out",
    "player.stars": "{n} stars",
    "player.streak": "{n}-day streak",
    "player.adminPage": "Admin page",
    "player.styleguide": "Styleguide",
    "player.signIn": "Sign in as a player",
    "player.adminOut": "Leave admin mode",
  },
  vi: {
    "player.profile": "Hồ sơ",
    "player.account": "Tài khoản của {name}",
    "player.signOut": "Đăng xuất",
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

/** The top bar's stars and the streak once there is one, unless a signed-in player hides them (a guest's only way to the profile), and the menu of who is playing: a guest's is the sign-in button, or the admin's menu in admin mode. */
export function PlayerBar() {
  const t = useT();
  const me = useMe();
  const admin = useAdmin();
  const game = useGame();
  const { hideStats } = usePrefs();
  const { current } = streakNow(game);
  const stars = String(game.balance);
  const streak = String(current);
  return (
    <div class="player">
      {!(me && hideStats) && (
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
          <span class="sr-only">{t("player.profile")}</span>
        </a>
      )}
      {me && <PlayerMenu me={me} />}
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

/** The admin's entries, the last one apart: it leaves admin mode. */
function useAdminItems(): { pages: MenuItem[]; leave: MenuItem[] } {
  const t = useT();
  const { route } = useLocation();
  return {
    pages: [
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
    ],
    leave: isLocalAdmin()
      ? []
      : [
          {
            key: "leave",
            icon: "sign-out",
            text: t("player.adminOut"),
            onPick: async () => {
              if (!(await adminLogout())) toast(t("common.failed"));
            },
          },
        ],
  };
}

function PlayerMenu({ me }: { me: Me }) {
  const t = useT();
  const { route } = useLocation();
  const admin = useAdmin();
  const { pages, leave } = useAdminItems();
  return (
    <Menu
      face={<Avatar id={me.avatar} />}
      label={t("player.account", { name: me.nickname })}
      items={[
        {
          key: "profile",
          icon: "user",
          text: t("player.profile"),
          onPick: () => route("/profile"),
        },
        {
          key: "settings",
          icon: "settings",
          text: t("settings.title"),
          onPick: openSettings,
        },
        ...(admin ? [...pages, ...leave] : []),
        {
          key: "sign-out",
          icon: "sign-out",
          text: t("player.signOut"),
          onPick: () =>
            account.signOut().catch(() => toast(t("common.failed"))),
        },
      ]}
    />
  );
}

function AdminMenu() {
  const t = useT();
  const { pages, leave } = useAdminItems();
  return (
    <Menu
      text="Admin"
      label="Admin"
      variant="secondary"
      items={[
        ...pages,
        {
          key: "player",
          icon: "user",
          text: t("player.signIn"),
          onPick: openSignIn,
        },
        ...leave,
      ]}
    />
  );
}
