import { useState } from "preact/hooks";
import { cleanNickname, NICKNAME_MAX } from "../../core/nickname.ts";
import { AvatarPicker } from "../avatar/AvatarPicker";
import { addMessages, useT } from "../i18n";
import type { Me } from "../store/account.ts";
import { account } from "../store/game.ts";
import { Button } from "../ui/Button";
import { toast } from "../ui/Toast";

addMessages({
  en: {
    "profile.own":
      "Brainful takes no name and no picture from Google or GitHub: choose your own here.",
    "profile.nickname": "Nickname",
    "profile.nicknameRule": "1 to {n} characters, shown on the leaderboards.",
    "profile.save": "Save",
    "profile.saved": "Saved.",
    "profile.anonymous": "Anonymous on the leaderboards",
    "profile.anonymousNote":
      'Others see your rank as "Anonymous player" and no stats on your page. Levels you publish still show your nickname. It can take up to a minute until everybody sees it.',
  },
  vi: {
    "profile.own":
      "Brainful không lấy tên hay ảnh từ Google hoặc GitHub: bạn tự chọn ở đây.",
    "profile.nickname": "Biệt danh",
    "profile.nicknameRule": "Từ 1 đến {n} ký tự, hiện trên bảng xếp hạng.",
    "profile.save": "Lưu",
    "profile.saved": "Đã lưu.",
    "profile.anonymous": "Ẩn danh trên bảng xếp hạng",
    "profile.anonymousNote":
      'Người khác thấy hạng của bạn là "Người chơi ẩn danh" và không xem được số liệu trên trang của bạn. Màn bạn đăng vẫn hiện biệt danh. Có thể mất đến một phút để mọi người thấy thay đổi.',
  },
});

/** How the player looks to others: avatar, nickname, anonymous or not. */
export function SettingsProfile({ me }: { me: Me }) {
  const t = useT();
  const [draft, setDraft] = useState<string | null>(null);
  const nickname = cleanNickname(draft ?? me.nickname);
  const failed = () => toast(t("common.failed"));
  const save = async (e: Event) => {
    e.preventDefault();
    if (!nickname) return;
    try {
      await account.editMe({ nickname });
      setDraft(null);
      toast(t("profile.saved"));
    } catch {
      failed();
    }
  };
  return (
    <>
      <AvatarPicker
        id={me.avatar}
        onPick={(avatar) => account.editMe({ avatar }).catch(failed)}
        onPicture={(data) => account.setPicture(data).catch(failed)}
      />
      <div class="profile__settings">
        <p class="note">{t("profile.own")}</p>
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
              account.editMe({ hidden: e.currentTarget.checked }).catch(failed)
            }
          />
          {t("profile.anonymous")}
        </label>
        <p id="anonymous-note" class="note note--small">
          {t("profile.anonymousNote")}
        </p>
      </div>
    </>
  );
}
