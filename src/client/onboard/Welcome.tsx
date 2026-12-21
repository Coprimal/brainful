import { useRef, useState } from "preact/hooks";
import { openSignIn } from "../account/SignIn";
import { addMessages, useT } from "../i18n";
import { useModal } from "../modal";
import { useMe } from "../store/game.ts";
import { readText, storeKey, writeText } from "../store/storage.ts";
import { Button } from "../ui/Button";
import { Wordmark } from "../ui/Wordmark";

addMessages({
  en: {
    "welcome.title": "Welcome to",
    "welcome.text": "Little logic puzzles, one calm minute at a time.",
    "welcome.guest":
      "As a guest, your progress is kept in this browser only. Clearing its data, a private window or another device means starting over.",
    "welcome.signIn": "Sign in to keep your progress",
    "welcome.play": "Play as guest",
  },
  vi: {
    "welcome.title": "Chào mừng bạn đến với",
    "welcome.text": "Những câu đố logic nhỏ, mỗi lần một phút thư thái.",
    "welcome.guest":
      "Khi chơi với tư cách khách, tiến độ chỉ được lưu trong trình duyệt này. Xóa dữ liệu trình duyệt, dùng cửa sổ riêng tư hoặc đổi thiết bị là phải chơi lại từ đầu.",
    "welcome.signIn": "Đăng nhập để giữ tiến độ",
    "welcome.play": "Chơi với tư cách khách",
  },
});

const KEY = storeKey("welcome.v1");

/** Shown once, on a guest's first visit to Home; not when storage is blocked. */
export function Welcome() {
  const [open, setOpen] = useState(() => readText(KEY) === null);
  if (useMe() || !open) return null;
  return (
    <WelcomeDialog
      onClose={() => {
        writeText(KEY, "guest");
        setOpen(false);
      }}
    />
  );
}

function WelcomeDialog({ onClose }: { onClose(): void }) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const signIn = useRef(false);
  const close = useModal(ref, () => {
    onClose();
    if (signIn.current) openSignIn();
  });
  return (
    <div class="backdrop">
      <button
        type="button"
        class="backdrop__bg"
        tabIndex={-1}
        aria-hidden="true"
        onClick={close}
      />
      <div
        ref={ref}
        class="dialog welcome"
        role="dialog"
        aria-modal="true"
        aria-labelledby="welcome-title"
        tabIndex={-1}
      >
        <div class="dialog__body">
          <img src="/logo.png" alt="" width="56" height="56" />
          <h2 id="welcome-title" class="page-title">
            {t("welcome.title")} <Wordmark />
          </h2>
          <p>{t("welcome.text")}</p>
          <Button onClick={close}>{t("welcome.play")}</Button>
          <Button
            variant="secondary"
            onClick={() => {
              signIn.current = true;
              close();
            }}
          >
            {t("welcome.signIn")}
          </Button>
          <p class="note">{t("welcome.guest")}</p>
        </div>
      </div>
    </div>
  );
}
