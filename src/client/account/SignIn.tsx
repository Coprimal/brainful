import { useEffect, useRef, useState } from "preact/hooks";
import { api } from "../api.ts";
import { addMessages, useT } from "../i18n";
import { useModal } from "../modal";
import { isRecord } from "../store/guest.ts";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { toast } from "../ui/Toast";
import {
  canUsePasskeys,
  passkeyError,
  passkeySignIn,
  useUntilGone,
} from "./passkeys.ts";

addMessages({
  en: {
    "signIn.button": "Sign in",
    "signIn.title": "Sign in",
    "signIn.text":
      "Your progress goes with you to every device, and your name onto the leaderboards. What you played as a guest comes along.",
    "signIn.createTitle": "Sign in or sign up",
    "signIn.createText":
      "You need an account to create levels: your drafts are saved to it. No account yet? The first sign-in makes one.",
    "signIn.with": "Continue with {name}",
    "signIn.soon": "Coming soon",
    "signIn.passkey": "Use a passkey",
    "signIn.unknownPasskey": "This passkey is not known here.",
    "signIn.tooMany": "Too many tries. Wait a minute, then try again.",
    "signIn.dev": "Dev login (this computer only)",
    "signIn.privacy":
      "We take only an account number from Google or GitHub: no email, no name, no picture. You get a random nickname and avatar, and can change both in Settings.",
  },
  vi: {
    "signIn.button": "Đăng nhập",
    "signIn.title": "Đăng nhập",
    "signIn.text":
      "Tiến độ theo bạn trên mọi thiết bị, tên bạn có trên bảng xếp hạng. Những gì bạn đã chơi với tư cách khách cũng được chuyển sang.",
    "signIn.createTitle": "Đăng nhập hoặc đăng ký",
    "signIn.createText":
      "Bạn cần có tài khoản để tạo màn: bản nháp được lưu vào đó. Chưa có tài khoản? Lần đăng nhập đầu tiên sẽ tạo luôn cho bạn.",
    "signIn.with": "Tiếp tục với {name}",
    "signIn.soon": "Sắp có",
    "signIn.passkey": "Dùng passkey",
    "signIn.unknownPasskey": "Passkey này không có ở đây.",
    "signIn.tooMany": "Bạn đã thử quá nhiều lần. Hãy đợi một phút rồi thử lại.",
    "signIn.dev": "Đăng nhập thử (chỉ trên máy này)",
    "signIn.privacy":
      "Chúng tôi chỉ lấy một mã số tài khoản từ Google hoặc GitHub: không email, không tên, không ảnh. Bạn nhận một biệt danh và ảnh đại diện ngẫu nhiên, đổi được cả hai trong Cài đặt.",
  },
});

/** What the sheet is open for: anything, or to create a level. */
type For = "any" | "create";
let open: For | null = null;
const listeners = new Set<(open: For | null) => void>();
function setOpen(next: For | null) {
  open = next;
  for (const listener of listeners) listener(next);
}

/** Opens the sign-in sheet, from any page. */
export const openSignIn = () => setOpen("any");

/** The same for a guest who wants to create a level. */
export const openSignInToCreate = () => setOpen("create");

/** Once in the app: the sheet, while it is open. */
export function SignIn() {
  const [shown, setShown] = useState(open);
  useEffect(() => {
    listeners.add(setShown);
    setShown(open);
    return () => {
      listeners.delete(setShown);
    };
  }, []);
  return shown && <SignInDialog why={shown} onClose={() => setOpen(null)} />;
}

export const PROVIDERS = { google: "Google", github: "GitHub" } as const;

function SignInDialog({ why, onClose }: { why: For; onClose(): void }) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const close = useModal(ref, onClose);
  const gone = useUntilGone();
  const [busy, setBusy] = useState(false);
  /** Which ones the server has set up; undefined until it says so. */
  const [on, setOn] = useState<Record<string, unknown>>();
  useEffect(() => {
    api("GET", "/api/auth/providers").then(
      (r) => setOn(isRecord(r) ? r : {}),
      () => {
        toast(t("common.failed"));
        close();
      },
    );
  }, []);

  const devLogin = async () => {
    setBusy(true);
    try {
      await api("POST", "/api/auth/dev", { name: "Dev" });
      location.assign("/?signedIn=1"); // as the providers come back
    } catch {
      toast(t("common.failed"));
      setBusy(false);
    }
  };

  const withPasskey = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (await passkeySignIn(gone)) return location.assign("/?signedIn=1");
    } catch (e) {
      toast(t(passkeyError(e)));
    }
    setBusy(false);
  };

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
        class="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sign-in-title"
        tabIndex={-1}
      >
        <div class="dialog__header">
          <h2 id="sign-in-title" class="dialog__title">
            {t(why === "create" ? "signIn.createTitle" : "signIn.title")}
          </h2>
          <button
            type="button"
            class="dialog__close"
            aria-label={t("common.close")}
            onClick={close}
          >
            <Icon name="close" size={16} />
          </button>
        </div>
        <div class="dialog__body">
          <p>{t(why === "create" ? "signIn.createText" : "signIn.text")}</p>
          {Object.entries(PROVIDERS).map(([id, name]) =>
            on?.[id] ? (
              <a
                key={id}
                class="btn btn--secondary btn--md"
                href={`/api/auth/${id}/start`}
                // For the worker: the client's router takes "_self" links.
                target="_top"
              >
                {t("signIn.with", { name })}
              </a>
            ) : (
              <Button key={id} variant="secondary" disabled>
                {t("signIn.with", { name })}
                {on && <span class="chip">{t("signIn.soon")}</span>}
              </Button>
            ),
          )}
          {canUsePasskeys() && (
            // Not disabled while busy: a closed prompt gives the focus back
            <Button variant="secondary" aria-busy={busy} onClick={withPasskey}>
              {t("signIn.passkey")}
            </Button>
          )}
          {on?.dev === true && (
            <Button variant="secondary" disabled={busy} onClick={devLogin}>
              {t("signIn.dev")}
            </Button>
          )}
          <p class="note">{t("signIn.privacy")}</p>
        </div>
      </div>
    </div>
  );
}
