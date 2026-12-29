import type { ComponentChildren } from "preact";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { cleanText } from "../../core/nickname.ts";
import { api, isStatus } from "../api.ts";
import { addMessages, plain, useLanguage, useT } from "../i18n";
import type { Me } from "../store/account.ts";
import { account } from "../store/game.ts";
import { isRecord } from "../store/guest.ts";
import { Button } from "../ui/Button";
import { toast } from "../ui/Toast";
import {
  addPasskey,
  canUsePasskeys,
  deviceName,
  forgetPasskey,
  isAddedAlready,
  passkeyError,
  passkeySignIn,
  useUntilGone,
} from "./passkeys.ts";
import { SettingsWait } from "./Settings";
import { PROVIDERS } from "./SignIn";

addMessages({
  en: {
    "ways.accounts": "Accounts",
    "ways.accountsNote":
      "Only for signing in: we take no email, no name and no picture from them.",
    "ways.dev": "Dev login",
    "ways.link": "Link",
    "ways.unlink": "Unlink",
    "ways.passkeys": "Passkeys",
    "ways.passkeysNote":
      "Sign in with your fingerprint, your face or the screen lock.",
    "ways.unsupported": "This browser cannot use passkeys.",
    "ways.added": "Added {date}",
    "ways.add": "Add a passkey",
    "ways.addDone": "Passkey added.",
    "ways.already": "This device already has a passkey for this account.",
    "ways.full":
      "{n} passkeys are the most there can be. Remove one to add another.",
    "ways.rename": "Rename",
    "ways.name": "Name of the passkey",
    "ways.save": "Save",
    "ways.remove": "Remove",
    "ways.removeAsk":
      "Remove this passkey? Your other devices will be signed out.",
    "ways.removeDone": "Passkey removed.",
    "ways.unlinkAsk":
      "Unlink this account? Your other devices will be signed out.",
    "ways.unlinkDone": "Unlinked.",
    "ways.only":
      "This is your only way to sign in, so it cannot be removed. If it is lost, nobody can open the account again: add a second one.",
    "ways.last": "The last way to sign in cannot be removed.",
    "ways.failed": "Your ways to sign in could not load.",
    "ways.retry": "Try again",
    "again.title": "Sign in again to go on",
    "again.note": "Your last sign-in was more than 10 minutes ago.",
    "again.none":
      "None of your ways to sign in works in this browser. Try another browser or device.",
    "danger.title": "Danger zone",
    "danger.note":
      "Deletes your account and all its progress for good. We ask once more before it happens.",
    "erase.title": "Delete account",
    "erase.all":
      "Your account is deleted at once and for good: progress, stars, times, IQ tests, favorites, drafts, levels you took down and your ways to sign in.",
    "erase.levels":
      'Your published levels stay, by "Deleted player". You cannot take them down afterwards.',
    "erase.passkeys":
      "Your passkeys will stop working. Remove them from your devices too.",
    "erase.boards": "The leaderboards can take up to a minute to follow.",
    "erase.type": 'To go on, type your nickname: "{name}"',
    "erase.done": "Your account is deleted.",
  },
  vi: {
    "ways.accounts": "Tài khoản",
    "ways.accountsNote":
      "Chỉ dùng để đăng nhập: chúng tôi không lấy email, tên hay ảnh từ đó.",
    "ways.dev": "Đăng nhập thử",
    "ways.link": "Liên kết",
    "ways.unlink": "Gỡ",
    "ways.passkeys": "Passkey",
    "ways.passkeysNote":
      "Đăng nhập bằng vân tay, khuôn mặt hoặc khóa màn hình.",
    "ways.unsupported": "Trình duyệt này không dùng được passkey.",
    "ways.added": "Thêm ngày {date}",
    "ways.add": "Thêm passkey",
    "ways.addDone": "Đã thêm passkey.",
    "ways.already": "Thiết bị này đã có passkey cho tài khoản này.",
    "ways.full": "Chỉ có thể có tối đa {n} passkey. Hãy gỡ một cái để thêm.",
    "ways.rename": "Đổi tên",
    "ways.name": "Tên passkey",
    "ways.save": "Lưu",
    "ways.remove": "Gỡ",
    "ways.removeAsk": "Gỡ passkey này? Các thiết bị khác sẽ bị đăng xuất.",
    "ways.removeDone": "Đã gỡ passkey.",
    "ways.unlinkAsk":
      "Gỡ liên kết tài khoản này? Các thiết bị khác sẽ bị đăng xuất.",
    "ways.unlinkDone": "Đã gỡ liên kết.",
    "ways.only":
      "Đây là cách đăng nhập duy nhất của bạn nên không gỡ được. Nếu mất nó, không ai mở lại được tài khoản: hãy thêm một cách nữa.",
    "ways.last": "Không thể gỡ cách đăng nhập cuối cùng.",
    "ways.failed": "Không tải được các cách đăng nhập của bạn.",
    "ways.retry": "Thử lại",
    "again.title": "Đăng nhập lại để tiếp tục",
    "again.note": "Lần đăng nhập gần nhất của bạn đã quá 10 phút.",
    "again.none":
      "Không có cách đăng nhập nào của bạn dùng được trong trình duyệt này. Hãy thử trình duyệt hoặc thiết bị khác.",
    "danger.title": "Vùng nguy hiểm",
    "danger.note":
      "Xoá hẳn tài khoản cùng toàn bộ tiến độ. Chúng tôi sẽ hỏi lại trước khi xoá.",
    "erase.title": "Xoá tài khoản",
    "erase.all":
      "Tài khoản bị xoá ngay và không thể khôi phục: tiến độ, sao, thời gian, các bài kiểm tra IQ, màn yêu thích, bản nháp, màn đã gỡ xuống và các cách đăng nhập của bạn.",
    "erase.levels":
      'Các màn bạn đã đăng vẫn còn, ghi là của "Người chơi đã xoá". Sau đó bạn không gỡ chúng xuống được nữa.',
    "erase.passkeys":
      "Passkey của bạn sẽ không dùng được nữa. Hãy xoá cả trên thiết bị của bạn.",
    "erase.boards": "Bảng xếp hạng có thể mất đến một phút để cập nhật.",
    "erase.type": 'Để tiếp tục, hãy gõ biệt danh của bạn: "{name}"',
    "erase.done": "Tài khoản của bạn đã được xoá.",
  },
});

// As in worker/passkeys.ts
const MAX_PASSKEYS = 10;
const NAME_MAX = 40;

type Passkey = { id: string; name: string; createdAt: number };
type Ways = {
  identities: string[];
  passkeys: Passkey[];
  /** Signed in within the last 10 minutes, as changes here need it. */
  recent: boolean;
  /** The sign-ins that the server has set up. */
  on: Record<string, unknown>;
};

async function fetchWays(): Promise<Ways> {
  const [ways, on] = await Promise.all([
    api("GET", "/api/ways"),
    api("GET", "/api/auth/providers"),
  ]);
  const ok =
    isRecord(ways) &&
    Array.isArray(ways.identities) &&
    Array.isArray(ways.passkeys) &&
    isRecord(on);
  if (!ok) throw new Error("/api/ways: not the ways to sign in");
  return { ...(ways as Omit<Ways, "on">), on };
}

/** Off to the provider, which comes back to /?link=... (start.ts). */
async function goLink(provider: string, signal: AbortSignal) {
  const answer = await api("POST", `/api/links/${provider}`);
  if (!isRecord(answer) || typeof answer.url !== "string") {
    throw new Error("/api/links: no url");
  }
  if (signal.aborted) return;
  location.assign(answer.url);
  await new Promise(() => {}); // busy until this page is gone
}

/** Signed out on another device: this shows it, and closes the settings. */
const checkSession = () => account.sync().catch(() => {});

/** What is open in place of the list, or in one of its rows. */
type View =
  | { kind: "remove" | "rename"; id: string }
  | { kind: "again"; then(): void }
  | { kind: "erase" };

/**
 * The ways to sign in to this account, linked accounts and passkeys, and its
 * end.
 */
export function Security({ me }: { me: Me }) {
  const t = useT();
  const language = useLanguage();
  const signal = useUntilGone();
  const root = useRef<HTMLDivElement>(null);
  const [ways, setWays] = useState<Ways>();
  const [failed, setFailed] = useState(false);
  const [view, setView] = useState<View | null>(null);
  /** The button whose change is on its way. */
  const [busy, setBusy] = useState<string | null>(null);
  /** The button that was pressed last: the focus goes back to it. */
  const from = useRef("");

  const load = async () => {
    try {
      setWays(await fetchWays());
      setFailed(false);
    } catch (e) {
      setWays(undefined);
      setFailed(true);
      if (isStatus(e, 401)) checkSession();
    }
  };
  useEffect(() => {
    load();
    // Back from a provider's page to this one, as it was left: busy.
    const onShow = (e: PageTransitionEvent) => {
      if (!e.persisted) return;
      setBusy(null);
      setView(null);
      load();
    };
    addEventListener("pageshow", onShow);
    return () => removeEventListener("pageshow", onShow);
  }, []);

  // What had the focus is gone, with a pane or a row.
  useLayoutEffect(() => {
    if (view || document.activeElement !== document.body) return;
    const button = root.current?.querySelector<HTMLElement>(
      `[data-way="${from.current}"]:not(:disabled)`,
    );
    (button ?? root.current?.closest<HTMLElement>(".dialog"))?.focus();
  }, [view, ways, failed]);

  const again = (then: () => void) => setView({ kind: "again", then });

  /** Makes a change; when it needs a new sign-in, it goes on after that. */
  const run = async (key: string, change: () => Promise<unknown>) => {
    if (busy) return;
    from.current = key;
    setBusy(key);
    try {
      await change();
    } catch (e) {
      if (isStatus(e, 403)) again(() => run(key, change));
      else if (isStatus(e, 401)) checkSession();
      else if (isStatus(e, 404) || isStatus(e, 409)) {
        // Changed meanwhile, on another device: the list says how it is.
        if (isStatus(e, 409)) {
          toast(
            t(key === "add" ? "ways.full" : "ways.last", {
              n: String(MAX_PASSKEYS),
            }),
          );
        }
        await load();
        setView(null);
      } else toast(t(isAddedAlready(e) ? "ways.already" : "common.failed"));
    }
    setBusy(null);
  };
  /** Starts what needs a recent sign-in: without one it would only fail. */
  const start = (key: string, then: () => void) => {
    from.current = key;
    if (ways?.recent) then();
    else again(then);
  };

  const add = () =>
    run("add", async () => {
      if (!(await addPasskey(deviceName(), signal))) return;
      toast(t("ways.addDone"));
      await load();
    });
  const link = (id: string) => run(id, () => goLink(id, signal));
  const unlink = (id: string) =>
    run(id, async () => {
      await api("DELETE", `/api/links/${id}`);
      toast(t("ways.unlinkDone"));
      await load();
      setView(null);
    });
  const remove = (id: string) =>
    run(id, async () => {
      await api("DELETE", `/api/passkeys/${id}`);
      forgetPasskey(id);
      toast(t("ways.removeDone"));
      await load();
      setView(null);
    });
  const rename = (id: string, name: string) =>
    run(`name-${id}`, async () => {
      await api("PATCH", `/api/passkeys/${id}`, { name });
      await load();
      setView(null);
    });
  const erase = (keys: Passkey[]) =>
    run("erase", async () => {
      try {
        await account.deleteAccount();
      } catch (e) {
        if (isStatus(e, 401) || isStatus(e, 403)) throw e;
        // Without an answer only the server knows whether the account is gone.
        // If so, this signs out and says it.
        await checkSession();
        if (account.me()) throw e;
        return;
      }
      toast(t("erase.done"));
      for (const { id } of keys) forgetPasskey(id);
    });

  if (failed) {
    return (
      <div class="ways" ref={root}>
        <div class="load-failed" role="alert">
          <p>{t("ways.failed")}</p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setFailed(false);
              load();
            }}
          >
            {t("ways.retry")}
          </Button>
        </div>
      </div>
    );
  }
  if (!ways) return <SettingsWait />;
  if (view?.kind === "again") {
    return (
      <div class="ways" ref={root}>
        <Again
          me={me}
          ways={ways}
          onBack={() => setView(null)}
          onDone={() => {
            setWays({ ...ways, recent: true });
            setView(null);
            view.then();
          }}
        />
      </div>
    );
  }

  const { identities, passkeys, on } = ways;
  if (view?.kind === "erase") {
    return (
      <div class="ways" ref={root}>
        <Erase
          nickname={me.nickname}
          hasPasskeys={passkeys.length > 0}
          busy={busy !== null}
          onConfirm={() => erase(passkeys)}
          onCancel={() => setView(null)}
        />
      </div>
    );
  }
  const only = identities.length + passkeys.length < 2;
  const full = passkeys.length >= MAX_PASSKEYS;
  const able = canUsePasskeys();
  /** The busy button stays enabled, or it would lose the focus. */
  const wayButton = (key: string) => ({
    "data-way": key,
    "aria-busy": busy === key,
    disabled: busy !== null && busy !== key,
  });
  const ask = (id: string) => () => setView({ kind: "remove", id });
  const removing = (id: string) => view?.kind === "remove" && view.id === id;

  const identity = (id: string, name: string) => (
    <li key={id} class="ways__row">
      <span class="ways__text">{name}</span>
      {removing(id) ? (
        <Confirm
          text={t("ways.unlinkAsk")}
          action={t("ways.unlink")}
          busy={busy !== null}
          onConfirm={() => unlink(id)}
          onCancel={() => setView(null)}
        />
      ) : identities.includes(id) ? (
        <Button
          variant="secondary"
          size="sm"
          {...wayButton(id)}
          disabled={only || wayButton(id).disabled}
          aria-label={`${t("ways.unlink")}: ${name}`}
          aria-describedby={only ? "ways-only" : undefined}
          onClick={() => start(id, ask(id))}
        >
          {t("ways.unlink")}
        </Button>
      ) : on[id] ? (
        <Button
          variant="secondary"
          size="sm"
          {...wayButton(id)}
          aria-label={`${t("ways.link")}: ${name}`}
          onClick={() => start(id, () => link(id))}
        >
          {t("ways.link")}
        </Button>
      ) : (
        <span class="chip">{t("signIn.soon")}</span>
      )}
    </li>
  );

  const passkey = ({ id, name, createdAt }: Passkey) => {
    if (view?.kind === "rename" && view.id === id) {
      return (
        <li key={id} class="ways__row">
          <Rename
            name={name}
            busy={busy !== null}
            onSave={(next) => rename(id, next)}
            onCancel={() => setView(null)}
          />
        </li>
      );
    }
    const date = new Date(createdAt).toLocaleDateString(language, {
      dateStyle: "medium",
    });
    return (
      <li key={id} class="ways__row">
        <span class="ways__text">
          <bdi>{name}</bdi>
          <span class="note">{t("ways.added", { date })}</span>
        </span>
        {removing(id) ? (
          <Confirm
            text={t("ways.removeAsk")}
            action={t("ways.remove")}
            busy={busy !== null}
            onConfirm={() => remove(id)}
            onCancel={() => setView(null)}
          />
        ) : (
          <span class="ways__actions">
            <Button
              variant="icon"
              size="sm"
              icon="pencil"
              {...wayButton(`name-${id}`)}
              label={`${t("ways.rename")}: ${name}`}
              data-tip={t("ways.rename")}
              onClick={() => {
                from.current = `name-${id}`;
                setView({ kind: "rename", id });
              }}
            />
            <Button
              variant="icon"
              size="sm"
              icon="trash"
              {...wayButton(id)}
              disabled={only || wayButton(id).disabled}
              label={`${t("ways.remove")}: ${name}`}
              data-tip={t("ways.remove")}
              aria-describedby={only ? "ways-only" : undefined}
              onClick={() => start(id, ask(id))}
            />
          </span>
        )}
      </li>
    );
  };

  return (
    <div class="ways" ref={root}>
      {only && (
        <p id="ways-only" class="ways__only">
          {t("ways.only")}
        </p>
      )}
      <section class="ways__part">
        <h3 class="ways__title">{t("ways.accounts")}</h3>
        <p class="note">{t("ways.accountsNote")}</p>
        <ul class="ways__list">
          {Object.entries(PROVIDERS).map(([id, name]) => identity(id, name))}
          {identities.includes("dev") && identity("dev", t("ways.dev"))}
        </ul>
      </section>
      <section class="ways__part">
        <h3 class="ways__title">{t("ways.passkeys")}</h3>
        <p class="note">{t(able ? "ways.passkeysNote" : "ways.unsupported")}</p>
        {passkeys.length > 0 && (
          <ul class="ways__list ways__devices">{passkeys.map(passkey)}</ul>
        )}
        {able && full && (
          <p class="note">{t("ways.full", { n: String(MAX_PASSKEYS) })}</p>
        )}
        {able && !full && (
          <Button
            variant="secondary"
            size="sm"
            icon="plus"
            class="ways__add"
            {...wayButton("add")}
            onClick={() => start("add", add)}
          >
            {t("ways.add")}
          </Button>
        )}
      </section>
      <section class="ways__part ways__danger">
        <h3 class="ways__title">{t("danger.title")}</h3>
        <p class="note">{t("danger.note")}</p>
        <Button
          variant="secondary"
          size="sm"
          icon="trash"
          class="ways__add"
          {...wayButton("erase")}
          onClick={() => start("erase", () => setView({ kind: "erase" }))}
        >
          {t("erase.title")}
        </Button>
      </section>
    </div>
  );
}

/** Asks once more, in the row itself. */
function Confirm({
  text,
  action,
  busy,
  onConfirm,
  onCancel,
}: {
  text: string;
  action: string;
  busy: boolean;
  onConfirm(): void;
  onCancel(): void;
}) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  // On "Cancel", the first one: a second Enter removes nothing.
  useLayoutEffect(() => ref.current?.querySelector("button")?.focus(), []);
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset needs a legend, this has its text
    <div ref={ref} class="ways__ask" role="group" aria-label={text}>
      <p class="note">{text}</p>
      <Button variant="secondary" size="sm" disabled={busy} onClick={onCancel}>
        {t("common.cancel")}
      </Button>
      <Button size="sm" aria-busy={busy} onClick={onConfirm}>
        {action}
      </Button>
    </div>
  );
}

function Rename({
  name,
  busy,
  onSave,
  onCancel,
}: {
  name: string;
  busy: boolean;
  onSave(name: string): void;
  onCancel(): void;
}) {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState(name);
  const next = cleanText(draft, NAME_MAX);
  useLayoutEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);
  return (
    <form
      class="ways__rename"
      onSubmit={(e) => {
        e.preventDefault();
        if (next) onSave(next);
      }}
    >
      <input
        ref={input}
        class="input"
        autocomplete="off"
        aria-label={t("ways.name")}
        aria-invalid={next === null}
        value={draft}
        onInput={(e) => setDraft(e.currentTarget.value)}
      />
      <Button
        type="submit"
        variant="secondary"
        aria-busy={busy}
        disabled={!next || next === name}
      >
        {t("ways.save")}
      </Button>
      <Button variant="ghost" disabled={busy} onClick={onCancel}>
        {t("common.cancel")}
      </Button>
    </form>
  );
}

/**
 * The same name, however it was typed: upper case, accents on their own, or
 * pasted with the marks around it.
 */
const sameName = (a: string, b: string) =>
  plain(a).trim().normalize("NFC").toLowerCase() ===
  b.trim().normalize("NFC").toLowerCase();

/**
 * What goes with the account and what stays, then the button that ends it: it
 * works once the nickname is typed.
 */
function Erase({
  nickname,
  hasPasskeys,
  busy,
  onConfirm,
  onCancel,
}: {
  nickname: string;
  hasPasskeys: boolean;
  busy: boolean;
  onConfirm(): void;
  onCancel(): void;
}) {
  const t = useT();
  const buttons = useRef<HTMLDivElement>(null);
  const [typed, setTyped] = useState("");
  // Said until it is known that there are none, also when that cannot be asked.
  const [published, setPublished] = useState(true);
  useEffect(() => {
    api("GET", "/api/creations").then(
      (answer) => {
        if (!isRecord(answer) || !Array.isArray(answer.entries)) return;
        setPublished(answer.entries.some((e) => e?.status === "published"));
      },
      () => {},
    );
  }, []);
  // On "Cancel", the first one: a second Enter deletes nothing.
  useLayoutEffect(() => buttons.current?.querySelector("button")?.focus(), []);
  return (
    <form
      class="ways__part"
      aria-labelledby="erase-title"
      aria-describedby="erase-text"
      onSubmit={(e) => {
        e.preventDefault();
        if (sameName(typed, nickname)) onConfirm();
      }}
    >
      <h3 id="erase-title" class="ways__title">
        {t("erase.title")}
      </h3>
      <div id="erase-text" class="ways__part">
        <p>{t("erase.all")}</p>
        {published && <p>{t("erase.levels")}</p>}
        {hasPasskeys && <p>{t("erase.passkeys")}</p>}
        <p class="note">{t("erase.boards")}</p>
      </div>
      <label class="field ways__type">
        {t("erase.type", { name: nickname })}
        <input
          class="input"
          autocomplete="off"
          autocapitalize="off"
          spellcheck={false}
          value={typed}
          onInput={(e) => setTyped(e.currentTarget.value)}
        />
      </label>
      <div ref={buttons} class="ways__confirm">
        <Button variant="secondary" disabled={busy} onClick={onCancel}>
          {t("common.cancel")}
        </Button>
        <Button
          type="submit"
          variant="danger"
          aria-busy={busy}
          disabled={!sameName(typed, nickname)}
        >
          {t("erase.title")}
        </Button>
      </div>
    </form>
  );
}

/** Signs in again with one of the player's own ways, without leaving. */
function Again({
  me,
  ways,
  onDone,
  onBack,
}: {
  me: Me;
  ways: Ways;
  onDone(): void;
  onBack(): void;
}) {
  const t = useT();
  const signal = useUntilGone();
  const title = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => title.current?.focus(), []);
  const [busy, setBusy] = useState<string | null>(null);

  /** `signIn` says whether it is the same player with a new sign-in. */
  const go = async (key: string, signIn: () => Promise<boolean>) => {
    if (busy) return;
    setBusy(key);
    try {
      const done = await signIn();
      if (signal.aborted) return; // left meanwhile: nothing goes on
      if (done) return onDone();
    } catch (e) {
      if (isStatus(e, 401)) checkSession();
      else toast(t(key === "passkey" ? passkeyError(e) : "common.failed"));
    }
    setBusy(null);
  };
  const devLogin = async () => {
    await api("POST", "/api/auth/dev", { name: "Dev" });
    const now = await api("GET", "/api/me");
    if (isRecord(now) && now.id === me.id) return true;
    location.reload(); // it was another test player's
    return false;
  };
  const provider = async (id: string) => {
    await goLink(id, signal);
    return false;
  };

  const way = (
    key: string,
    text: ComponentChildren,
    signIn: () => Promise<boolean>,
  ) => (
    <Button
      key={key}
      variant="secondary"
      aria-busy={busy === key}
      disabled={busy !== null && busy !== key}
      onClick={() => go(key, signIn)}
    >
      {text}
    </Button>
  );
  const { identities, passkeys, on } = ways;
  const list = [
    ...(passkeys.length > 0 && canUsePasskeys()
      ? [way("passkey", t("signIn.passkey"), () => passkeySignIn(signal, true))]
      : []),
    ...Object.entries(PROVIDERS)
      .filter(([id]) => identities.includes(id) && on[id])
      .map(([id, name]) =>
        way(id, t("signIn.with", { name }), () => provider(id)),
      ),
    ...(identities.includes("dev")
      ? [way("dev", t("ways.dev"), devLogin)]
      : []),
  ];
  return (
    <section class="ways__part">
      <div class="ways__head">
        <Button
          variant="icon"
          size="sm"
          icon="back"
          label={t("common.back")}
          onClick={onBack}
        />
        <h3 ref={title} class="ways__title" tabIndex={-1}>
          {t("again.title")}
        </h3>
      </div>
      <p class="note">{t(list.length > 0 ? "again.note" : "again.none")}</p>
      {list}
    </section>
  );
}
