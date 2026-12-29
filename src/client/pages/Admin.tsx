import { useEffect, useState } from "preact/hooks";
import { openSignIn } from "../account/SignIn";
import {
  adminLogin,
  adminLogout,
  adminStatus,
  type LoginResult,
  useAdmin,
} from "../admin.ts";
import { Reports } from "../community/Reports";
import { addMessages, useT } from "../i18n";
import { useMe } from "../store/game.ts";
import { AdminCard } from "../ui/AdminCard";
import { Button } from "../ui/Button";
import { Contents } from "../ui/Contents";
import { TabTitle } from "../ui/TabTitle";
import { AdminVisits, Puzzles, Reserve, useVisits } from "./AdminVisits";

addMessages({
  en: {
    "admin.title": "Admin",
    "admin.contents": "Contents",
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
    "admin.contents": "Mục lục",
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

/** What there is to look at in admin mode, and its contents. */
function Parts() {
  const t = useT();
  const counted = useVisits();
  const { visits } = counted;
  const parts = [
    { id: "moderation", name: t("reports.title"), body: <Reports /> },
    {
      id: "reserve",
      name: t("visits.reserve"),
      body: visits && visits.reserve.length > 0 && <Reserve {...visits} />,
    },
    {
      id: "visits",
      name: t("visits.title"),
      body: <AdminVisits {...counted} />,
    },
    {
      id: "puzzles",
      name: t("visits.puzzles"),
      body: visits && visits.plays.length + visits.levels.length > 0 && (
        <Puzzles {...visits} />
      ),
    },
  ].filter(({ body }) => body);
  return (
    <>
      <Contents label={t("admin.contents")} parts={parts} />
      {parts.map(({ id, body }) => (
        <div key={id} id={id} class="admin__part">
          {body}
        </div>
      ))}
    </>
  );
}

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
    // In English or Vietnamese whatever the page's language, so left to right
    <section class="page-body admin has-aside" dir="ltr">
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
      {admin && <Parts />}
    </section>
  );
}
