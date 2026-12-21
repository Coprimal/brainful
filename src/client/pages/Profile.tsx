import { useEffect, useState } from "preact/hooks";
import { utcDay } from "../../core/day.ts";
import { type Badge, badges } from "../../core/economy/badges.ts";
import { THEMES } from "../../core/economy/rules.ts";
import type { LevelEntry } from "../../core/level.ts";
import { cleanNickname, NICKNAME_MAX } from "../../core/nickname.ts";
import { streakNow } from "../account/PlayerBar";
import { openSignIn } from "../account/SignIn";
import { addMessages, useLocale, useT } from "../i18n";
import { allLevels } from "../level/data.ts";
import { LoadFailed } from "../level/LevelList";
import type { Me } from "../store/account.ts";
import { account, game, useGame, useMe } from "../store/game.ts";
import { clientType, clientTypes } from "../types/registry.ts";
import { Button } from "../ui/Button";
import { Icon, type IconName } from "../ui/Icon";
import { toast } from "../ui/Toast";

addMessages({
  en: {
    "profile.guest": "Guest",
    "profile.guestText":
      "Your progress is kept in this browser only. Sign in to keep it for good and to be on the leaderboards.",
    "profile.nickname": "Nickname",
    "profile.nicknameRule": "1 to {n} characters, shown on the leaderboards.",
    "profile.save": "Save",
    "profile.saved": "Saved.",
    "profile.visible": "Show me on leaderboards",
    "profile.signOut": "Sign out",
    "profile.stars": "Stars",
    "profile.streak": "Day streak",
    "profile.best": "Best streak",
    "profile.solved": "Levels solved",
    "profile.themes": "Board theme",
    "theme.default": "Classic",
    "theme.mint": "Mint",
    "theme.peach": "Peach",
    "theme.lilac": "Lilac",
    "profile.badges": "Badges",
    "profile.earned": "Earned",
  },
  vi: {
    "profile.guest": "Khách",
    "profile.guestText":
      "Tiến độ chỉ được lưu trong trình duyệt này. Đăng nhập để giữ lâu dài và có tên trên bảng xếp hạng.",
    "profile.nickname": "Biệt danh",
    "profile.nicknameRule": "Từ 1 đến {n} ký tự, hiện trên bảng xếp hạng.",
    "profile.save": "Lưu",
    "profile.saved": "Đã lưu.",
    "profile.visible": "Hiện tôi trên bảng xếp hạng",
    "profile.signOut": "Đăng xuất",
    "profile.stars": "Sao",
    "profile.streak": "Chuỗi ngày",
    "profile.best": "Chuỗi dài nhất",
    "profile.solved": "Màn đã giải",
    "profile.themes": "Chủ đề bàn chơi",
    "theme.default": "Cơ bản",
    "theme.mint": "Bạc hà",
    "theme.peach": "Đào",
    "theme.lilac": "Tử đinh hương",
    "profile.badges": "Huy hiệu",
    "profile.earned": "Đã đạt",
  },
});

/** /profile: who plays, what they have, and their settings. */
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
      <h1 class="page-title">{me ? me.nickname : t("profile.guest")}</h1>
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
      {me && <Settings key={me.id} me={me} />}
      <Themes />
      <Badges />
      {me && <SignOut />}
    </section>
  );
}

const failed = (t: ReturnType<typeof useT>) => () => toast(t("common.failed"));

function Settings({ me }: { me: Me }) {
  const t = useT();
  const [draft, setDraft] = useState<string | null>(null);
  const nickname = cleanNickname(draft ?? me.nickname);
  const save = async (e: Event) => {
    e.preventDefault();
    if (!nickname) return;
    try {
      await account.editMe({ nickname });
      setDraft(null);
      toast(t("profile.saved"));
    } catch {
      failed(t)();
    }
  };
  return (
    <div class="profile__settings">
      <form class="profile__name" onSubmit={save}>
        <label class="field">
          {t("profile.nickname")}
          <input
            class="input"
            autocomplete="off"
            aria-invalid={nickname === null}
            aria-describedby="nickname-rule"
            value={draft ?? me.nickname}
            onInput={(e) => setDraft(e.currentTarget.value)}
          />
        </label>
        <Button
          type="submit"
          variant="secondary"
          disabled={!nickname || nickname === me.nickname}
        >
          {t("profile.save")}
        </Button>
      </form>
      <p
        id="nickname-rule"
        class={nickname === null ? "note note--error" : "note"}
      >
        {t("profile.nicknameRule", { n: String(NICKNAME_MAX) })}
      </p>
      <label class="switch">
        <input
          type="checkbox"
          role="switch"
          aria-checked={!me.hidden}
          checked={!me.hidden}
          onChange={(e) =>
            account
              .editMe({ hidden: !e.currentTarget.checked })
              .catch(failed(t))
          }
        />
        {t("profile.visible")}
      </label>
    </div>
  );
}

/** The board themes the player owns; nothing without one. */
function Themes() {
  const t = useT();
  const { ledger, theme } = useGame();
  const owned = THEMES.filter((id) =>
    ledger.some((e) => e.id === `theme:${id}`),
  );
  if (owned.length === 0) return null;
  return (
    <section class="profile__part">
      <h2 class="section-title">{t("profile.themes")}</h2>
      <div class="themes">
        {[null, ...owned].map((id) => (
          <button
            key={id}
            type="button"
            class="themes__item"
            aria-pressed={theme === id}
            onClick={() => game.setTheme(id).catch(failed(t))}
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

/** "total-25" and "total-100" are the same badge with a higher goal. */
const series = (badge: Badge) => badge.id.replace(/-\d+$/, "");

/** The badges earned, then the next one of each kind. */
function Badges() {
  const t = useT();
  const locale = useLocale();
  const state = useGame();
  const [levels, setLevels] = useState<LevelEntry[]>();
  const [broken, setBroken] = useState(false);
  const load = () => {
    setBroken(false);
    allLevels().then(setLevels, () => setBroken(true));
  };
  useEffect(load, []);

  const today = utcDay(Date.now());
  const all = badges(Object.keys(clientTypes)).map((badge) => ({
    badge,
    count: levels ? badge.count({ ...state, levels, today }) : 0,
  }));
  const earned = all.filter(({ badge, count }) => count >= badge.goal);
  const next = all.filter(
    (b, i) =>
      b.count < b.badge.goal &&
      !all.slice(0, i).some(
        // An easier one of the same kind comes first.
        (o) => o.count < o.badge.goal && series(o.badge) === series(b.badge),
      ),
  );
  return (
    <section class="profile__part" aria-busy={!levels && !broken}>
      <h2 class="section-title">
        {t("profile.badges")}
        {levels && (
          <span class="chip">
            {earned.length}/{all.length}
          </span>
        )}
      </h2>
      {broken && <LoadFailed onRetry={load} />}
      {!broken && (
        <ul class="badges" data-loading={levels ? undefined : ""}>
          {[...earned, ...next].map(({ badge, count }) => {
            const type = badge.type ? clientType(badge.type) : undefined;
            const done = count >= badge.goal;
            return (
              <li
                key={badge.id}
                class="badges__item"
                data-earned={done || undefined}
              >
                <span class="badges__icon">
                  <Icon
                    name={type?.icon ?? (badge.icon as IconName)}
                    size={20}
                  />
                </span>
                <span class="badges__name">
                  {type && `${type.name[locale]}: `}
                  {badge.name[locale]}
                </span>
                <span class="badges__count">
                  {done ? t("profile.earned") : `${count}/${badge.goal}`}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function SignOut() {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const signOut = async () => {
    setBusy(true);
    await account.signOut().catch(failed(t));
    setBusy(false);
  };
  return (
    <Button
      variant="secondary"
      class="profile__out"
      disabled={busy}
      onClick={signOut}
    >
      {t("profile.signOut")}
    </Button>
  );
}
