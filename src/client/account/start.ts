import { api, sleep } from "../api.ts";
import { addMessages, translate } from "../i18n";
import { account, guest } from "../store/game.ts";
import { enter, type Notice } from "../store/session.ts";
import {
  defaultStore,
  readText,
  removeText,
  storeKey,
  writeText,
} from "../store/storage.ts";
import { toast } from "../ui/Toast";
import { openSettings } from "./Settings";

addMessages({
  en: {
    "session.moved": "Your guest progress is now in your account.",
    "session.leftOut": "Not moved: {what}.",
    "session.bonus": "{n} bonus stars (daily, trio, streak)",
    "session.solves": "{n} solves that did not check out",
    "session.spends": "{n} purchases your stars could not cover",
    "session.notMoved":
      "Your guest progress is not in your account yet. It is kept here; the next visit tries again.",
    "session.failed": "Sign-in did not work. Please try again.",
    "session.unfinished":
      "Could not reach the server to finish signing in. The next visit tries again.",
    "session.ended": "You have been signed out.",
    "link.ok": "Done. Your sign-in is up to date.",
    "link.taken": "That account already belongs to another player.",
    "link.again": "Sign in again first, then link it.",
    "link.failed": "Linking did not work. Please try again.",
  },
  vi: {
    "session.moved": "Tiến độ chơi với tư cách khách đã vào tài khoản của bạn.",
    "session.leftOut": "Không chuyển được: {what}.",
    "session.bonus": "{n} sao thưởng (câu đố ngày, bộ ba, chuỗi ngày)",
    "session.solves": "{n} lần giải không hợp lệ",
    "session.spends": "{n} lần mua không đủ sao",
    "session.notMoved":
      "Tiến độ chơi với tư cách khách chưa vào được tài khoản. Dữ liệu vẫn được giữ ở đây, lần truy cập sau sẽ thử lại.",
    "session.failed": "Đăng nhập không thành công. Bạn hãy thử lại.",
    "session.unfinished":
      "Chưa kết nối được máy chủ để đăng nhập xong. Lần truy cập sau sẽ thử lại.",
    "session.ended": "Phiên đăng nhập đã kết thúc.",
    "link.ok": "Xong. Thông tin đăng nhập của bạn đã được cập nhật.",
    "link.taken": "Tài khoản đó đã thuộc về một người chơi khác.",
    "link.again": "Hãy đăng nhập lại trước, rồi liên kết sau.",
    "link.failed": "Liên kết không thành công. Bạn hãy thử lại.",
  },
});

function notify(notice: Notice) {
  switch (notice.kind) {
    case "moved": {
      const left = (["bonus", "solves", "spends"] as const)
        .filter((what) => notice[what] > 0)
        .map((what) =>
          translate(`session.${what}`, { n: String(notice[what]) }),
        );
      const moved = translate("session.moved");
      if (left.length === 0) return toast(moved);
      const what = left.join(", ");
      return toast(`${moved} ${translate("session.leftOut", { what })}`, 9000);
    }
    case "not-moved":
      return toast(translate("session.notMoved"), 8000);
    case "failed":
      return toast(translate("session.failed"), 6000);
    case "unfinished":
      return toast(translate("session.unfinished"), 8000);
  }
}

/** Set from the sign-in's answer until the server has said who it is. */
const SIGNING_IN = storeKey("signingIn");

/** Takes the provider's answer out of the address: a reload is not a new one. */
function cleanAddress() {
  // Not when the player has moved on meanwhile.
  if (/[?&](sign(edI|I)n|link)=/.test(location.search)) {
    history.replaceState(null, "", location.pathname);
  }
}

/**
 * Back from a provider in the middle of the settings (Security.tsx): says how
 * it went and opens them again.
 */
async function endLink(result: string) {
  cleanAddress();
  // Who is signed in now: the session may have ended meanwhile.
  await account.sync().catch(() => {});
  const me = account.me();
  // Without a session only "failed" can be true.
  if (me || result === "failed") toast(translate(`link.${result}`), 6000);
  if (me) openSettings("security");
}

/**
 * Once per page load. Without a sign-in to finish or a copy of an account,
 * this is a guest and nothing is asked of the server.
 */
export async function startSession(): Promise<void> {
  const query = new URLSearchParams(location.search);
  if (query.get("signIn") === "failed") {
    cleanAddress();
    notify({ kind: "failed" });
  }
  const link = query.get("link");
  if (link && ["ok", "taken", "again", "failed"].includes(link)) {
    await endLink(link);
  }
  const answered = query.get("signedIn") === "1";
  if (answered && writeText(SIGNING_IN, "1")) cleanAddress();
  const fresh = answered || readText(SIGNING_IN) === "1";
  if (!fresh && !account.me()) return;
  const deps = { store: defaultStore(), account, guest, api, wait: sleep };
  const done = await enter({ ...deps, notify }, fresh);
  if (fresh && done) {
    removeText(SIGNING_IN);
    cleanAddress();
  }
}
