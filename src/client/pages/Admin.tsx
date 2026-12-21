import { useEffect, useState } from "preact/hooks";
import {
  adminLogin,
  adminLogout,
  adminStatus,
  type LoginResult,
  useAdmin,
} from "../admin.ts";
import { addMessages, useT } from "../i18n";
import { Button } from "../ui/Button";

addMessages({
  en: {
    "admin.title": "Admin",
    "admin.password": "Password",
    "admin.login": "Sign in",
    "admin.logout": "Sign out",
    "admin.on": "Admin mode is on. Every level has a Show solution button.",
    "admin.off":
      "Admin mode is not set up. Set ADMIN_PASSWORD (at least 12 characters) in .dev.vars, then restart the dev server.",
    "admin.wrong": "Wrong password.",
    "admin.too-many": "Too many tries. Wait a minute.",
    "admin.failed": "Could not reach the server. Try again.",
  },
  vi: {
    "admin.title": "Admin",
    "admin.password": "Mật khẩu",
    "admin.login": "Đăng nhập",
    "admin.logout": "Đăng xuất",
    "admin.on": "Đang ở chế độ admin. Mỗi màn chơi có nút Xem lời giải.",
    "admin.off":
      "Chế độ admin chưa được bật. Đặt ADMIN_PASSWORD (ít nhất 12 ký tự) trong .dev.vars rồi khởi động lại dev server.",
    "admin.wrong": "Sai mật khẩu.",
    "admin.too-many": "Thử quá nhiều lần. Hãy đợi một phút.",
    "admin.failed": "Không kết nối được máy chủ. Hãy thử lại.",
  },
});

/** /admin: the password form, or the way out. No page links here. */
export function Admin() {
  const t = useT();
  const admin = useAdmin();
  const [setUp, setSetUp] = useState<boolean | undefined>(undefined);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Exclude<LoginResult, "ok"> | undefined>();

  useEffect(() => {
    adminStatus().then(
      (status) => setSetUp(status.on),
      () => {
        setSetUp(true);
        setError("failed");
      },
    );
  }, []);

  const login = async (e: Event) => {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    const result = await adminLogin(password);
    setBusy(false);
    if (result === "ok") setPassword("");
    else setError(result);
  };
  const logout = async () => {
    setBusy(true);
    setError((await adminLogout()) ? undefined : "failed");
    setBusy(false);
  };

  return (
    <section class="page-body admin">
      <h1 class="page-title">{t("admin.title")}</h1>
      {setUp === undefined && !admin && (
        <span class="wait" role="status" aria-label={t("common.loading")}>
          <span class="spinner" />
        </span>
      )}
      {setUp === false && <p>{t("admin.off")}</p>}
      {admin && (
        <>
          <p>{t("admin.on")}</p>
          <Button variant="secondary" disabled={busy} onClick={logout}>
            {t("admin.logout")}
          </Button>
        </>
      )}
      {setUp && !admin && (
        <form class="admin__form" onSubmit={login}>
          <label class="admin__field">
            {t("admin.password")}
            <input
              class="input"
              type="password"
              autocomplete="current-password"
              required
              value={password}
              onInput={(e) => setPassword(e.currentTarget.value)}
            />
          </label>
          <Button type="submit" disabled={busy}>
            {t("admin.login")}
          </Button>
        </form>
      )}
      {error && <p role="alert">{t(`admin.${error}`)}</p>}
    </section>
  );
}
