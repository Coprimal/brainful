import { useEffect, useState } from "preact/hooks";
import { openSignIn } from "../account/SignIn";
import {
  adminLogin,
  adminLogout,
  adminStatus,
  type LoginResult,
  useAdmin,
} from "../admin.ts";
import { Pictures } from "../community/Pictures";
import { Reports } from "../community/Reports";
import { addMessages, useT } from "../i18n";
import { useMe } from "../store/game.ts";
import { AdminCard } from "../ui/AdminCard";
import { Button } from "../ui/Button";
import { TabTitle } from "../ui/TabTitle";
import { AdminVisits } from "./AdminVisits";

addMessages({
  en: {
    "admin.title": "Admin",
    "admin.password": "Password",
    "admin.login": "Sign in",
    "admin.logout": "Sign out",
    "admin.onTitle": "Admin mode is on",
    "admin.on": "Every level has a Show solution button.",
    "admin.local": "This local site is always in admin mode.",
    "admin.player": "Sign in as a player",
    "admin.offTitle": "Admin mode is not set up",
    "admin.off":
      "Set ADMIN_PASSWORD (at least 12 characters) in .dev.vars, then restart the dev server.",
    "admin.wrong": "Wrong password.",
    "admin.too-many": "Too many tries. Wait a minute.",
    "admin.failed": "Could not reach the server. Try again.",
  },
  vi: {
    "admin.title": "Admin",
    "admin.password": "Mật khẩu",
    "admin.login": "Đăng nhập",
    "admin.logout": "Đăng xuất",
    "admin.onTitle": "Đang ở chế độ admin",
    "admin.on": "Mỗi màn chơi có nút Xem lời giải.",
    "admin.local": "Trang chạy trên máy này luôn ở chế độ admin.",
    "admin.player": "Đăng nhập người chơi",
    "admin.offTitle": "Chế độ admin chưa được bật",
    "admin.off":
      "Đặt ADMIN_PASSWORD (ít nhất 12 ký tự) trong .dev.vars rồi khởi động lại dev server.",
    "admin.wrong": "Sai mật khẩu.",
    "admin.too-many": "Thử quá nhiều lần. Hãy đợi một phút.",
    "admin.failed": "Không kết nối được máy chủ. Hãy thử lại.",
  },
});

/**
 * /admin: the password form, or the way out, the players' sign-in, what
 * players reported, their own pictures and the visit statistics.
 */
export function Admin() {
  const t = useT();
  const admin = useAdmin();
  const me = useMe();
  const [setUp, setSetUp] = useState<boolean | undefined>(undefined);
  const [local, setLocal] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Exclude<LoginResult, "ok"> | undefined>();

  useEffect(() => {
    adminStatus().then(
      (status) => {
        setSetUp(status.on);
        setLocal(status.local === true);
      },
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

  const canLeave = setUp !== undefined && !local;
  return (
    <section class="page-body admin">
      <TabTitle text={t("admin.title")} />
      <h1 class="page-title">{t("admin.title")}</h1>
      {setUp === undefined && !admin && (
        <span class="wait" role="status" aria-label={t("common.loading")}>
          <span class="spinner" />
        </span>
      )}
      {setUp === false && (
        <AdminCard
          icon="settings"
          tone="navy"
          title={t("admin.offTitle")}
          note={t("admin.off")}
        />
      )}
      {admin && (
        <AdminCard
          icon="check"
          tone="mint"
          title={t("admin.onTitle")}
          note={
            <>
              <p>{t("admin.on")}</p>
              {local && <p>{t("admin.local")}</p>}
            </>
          }
        >
          {(!me || canLeave) && (
            <div class="admin__actions">
              {!me && (
                <Button variant="secondary" icon="user" onClick={openSignIn}>
                  {t("admin.player")}
                </Button>
              )}
              {canLeave && (
                <Button
                  variant="secondary"
                  icon="sign-out"
                  disabled={busy}
                  onClick={logout}
                >
                  {t("admin.logout")}
                </Button>
              )}
            </div>
          )}
        </AdminCard>
      )}
      {setUp && !admin && (
        <AdminCard icon="user" tone="navy" title={t("admin.login")}>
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
        </AdminCard>
      )}
      {error && <p role="alert">{t(`admin.${error}`)}</p>}
      {admin && <Reports />}
      {admin && <Pictures />}
      {admin && <AdminVisits />}
    </section>
  );
}
