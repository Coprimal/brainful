import { useState } from "preact/hooks";
import { openSignIn } from "../account/SignIn";
import { addMessages, useT } from "../i18n";
import { useGame, useMe } from "../store/game.ts";
import { readText, storeKey, writeText } from "../store/storage.ts";
import { Button } from "./Button";

addMessages({
  en: {
    "guest.banner":
      "You are playing as a guest: your progress is kept in this browser only.",
  },
  vi: {
    "guest.banner":
      "Bạn đang chơi với tư cách khách: tiến độ chỉ được lưu trong trình duyệt này.",
  },
});

/** Holds how many levels were solved when the banner was last dismissed. */
const KEY = storeKey("banner.v1");
/** It comes back after this many more. */
const AGAIN_AFTER = 5;

/** Reminds a guest with something to lose where the progress is kept. */
export function GuestBanner() {
  const t = useT();
  const me = useMe();
  const solved = Object.keys(useGame().solves).length;
  const [dismissed, setDismissed] = useState(() => Number(readText(KEY)) || 0);
  const from = dismissed === 0 ? 1 : dismissed + AGAIN_AFTER;
  if (me || solved < from) return null;
  return (
    <aside class="banner">
      <div class="banner__in">
        <p>{t("guest.banner")}</p>
        <Button variant="secondary" size="sm" onClick={openSignIn}>
          {t("signIn.button")}
        </Button>
        <Button
          variant="icon"
          size="sm"
          icon="close"
          label={t("common.close")}
          onClick={() => {
            writeText(KEY, String(solved));
            setDismissed(solved);
          }}
        />
      </div>
    </aside>
  );
}
