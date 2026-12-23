import { useState } from "preact/hooks";
import { THEMES, type Theme } from "../../core/economy/rules.ts";
import { cleanNickname, NICKNAME_MAX } from "../../core/nickname.ts";
import { streakNow } from "../account/PlayerBar";
import { openSignIn } from "../account/SignIn";
import { previewTheme, useAdmin, useBoardTheme } from "../admin.ts";
import { Badges } from "../badges/Badges";
import { addMessages, useT } from "../i18n";
import "../shop/strings.ts";
import type { Me } from "../store/account.ts";
import { account, game, useGame, useMe } from "../store/game.ts";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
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
    "profile.anonymous": "Anonymous on the leaderboards",
    "profile.anonymousNote":
      'Others see your rank as "Anonymous player" and no stats on your page. It can take up to a minute.',
    "profile.signOut": "Sign out",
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
    "profile.nickname": "Biệt danh",
    "profile.nicknameRule": "Từ 1 đến {n} ký tự, hiện trên bảng xếp hạng.",
    "profile.save": "Lưu",
    "profile.saved": "Đã lưu.",
    "profile.anonymous": "Ẩn danh trên bảng xếp hạng",
    "profile.anonymousNote":
      'Người khác thấy hạng của bạn là "Người chơi ẩn danh" và không xem được số liệu trên trang của bạn. Có thể mất đến một phút.',
    "profile.signOut": "Đăng xuất",
    "profile.stars": "Sao",
    "profile.streak": "Chuỗi ngày",
    "profile.best": "Chuỗi dài nhất",
    "profile.solved": "Màn đã giải",
    "profile.themes": "Chủ đề bàn chơi",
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
          aria-checked={me.hidden}
          aria-describedby="anonymous-note"
          checked={me.hidden}
          onChange={(e) =>
            account.editMe({ hidden: e.currentTarget.checked }).catch(failed(t))
          }
        />
        {t("profile.anonymous")}
      </label>
      <p id="anonymous-note" class="note">
        {t("profile.anonymousNote")}
      </p>
    </div>
  );
}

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
