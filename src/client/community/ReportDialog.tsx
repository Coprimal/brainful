import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { REPORT_REASONS, type ReportReason } from "../../core/creation.ts";
import { openSignIn } from "../account/SignIn";
import { api, isStatus } from "../api.ts";
import { addMessages, useT } from "../i18n";
import { useModal } from "../modal";
import { useMe } from "../store/game.ts";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { toast } from "../ui/Toast";
import "./community.css";
import "./strings.ts";

addMessages({
  en: {
    "report.button": "Report",
    "report.title": "Report this level",
    "report.why": "What is wrong with it?",
    "report.offensive-title": "The title or name is offensive",
    "report.broken": "It cannot be solved or is broken",
    "report.copied": "It copies someone else's level",
    "report.other": "Something else",
    "report.send": "Send",
    "report.thanks": "Thank you. We will have a look.",
    "report.guest": "You need an account to report a level.",
    "report.signedOut": "You are signed out. Please sign in again.",
  },
  vi: {
    "report.button": "Báo cáo",
    "report.title": "Báo cáo màn chơi này",
    "report.why": "Màn này có vấn đề gì?",
    "report.offensive-title": "Tên màn hoặc tên người tạo gây phản cảm",
    "report.broken": "Không giải được hoặc bị lỗi",
    "report.copied": "Sao chép màn của người khác",
    "report.other": "Lý do khác",
    "report.send": "Gửi",
    "report.thanks": "Cảm ơn bạn. Chúng tôi sẽ xem lại màn này.",
    "report.guest": "Bạn cần có tài khoản để báo cáo màn chơi.",
    "report.signedOut": "Bạn đã bị đăng xuất. Hãy đăng nhập lại nhé.",
  },
});

/** A player says what is wrong with another player's level. */
export function ReportDialog({ id, onClose }: { id: string; onClose(): void }) {
  const t = useT();
  const me = useMe();
  const ref = useRef<HTMLDivElement>(null);
  const signIn = useRef(false);
  const close = useModal(ref, onClose);
  // Only once this dialog is gone and the page scrolls again (useModal's own
  // cleanup, just before): the next one keeps what it finds.
  useLayoutEffect(
    () => () => {
      if (signIn.current) openSignIn();
    },
    [],
  );
  const [reason, setReason] = useState<ReportReason>();
  const [busy, setBusy] = useState(false);
  const [signedOut, setSignedOut] = useState(false);
  const canSend = me !== null && !signedOut;

  const send = async () => {
    setBusy(true);
    try {
      await api("POST", `/api/community/${id}/report`, { reason });
      toast(t("report.thanks"));
      close();
    } catch (e) {
      if (isStatus(e, 401)) setSignedOut(true);
      else toast(t(isStatus(e, 404) ? "made.gone" : "common.failed"));
      setBusy(false);
    }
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
        aria-labelledby="report-title"
        tabIndex={-1}
      >
        <div class="dialog__header">
          <h2 id="report-title" class="dialog__title">
            {t("report.title")}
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
          {canSend ? (
            <ReasonChoice
              label={t("report.why")}
              value={reason}
              disabled={busy}
              onPick={setReason}
            />
          ) : (
            <p role={signedOut ? "alert" : undefined}>
              {t(signedOut ? "report.signedOut" : "report.guest")}
            </p>
          )}
        </div>
        <div class="dialog__footer">
          <Button variant="secondary" size="sm" onClick={close}>
            {t("common.cancel")}
          </Button>
          {canSend ? (
            <Button size="sm" disabled={busy || !reason} onClick={send}>
              {t("report.send")}
            </Button>
          ) : (
            <Button
              size="sm"
              onClick={() => {
                signIn.current = true;
                close();
              }}
            >
              {t("signIn.button")}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

/** One of the fixed reasons, for a player's report and for the admin. */
export function ReasonChoice({
  label,
  value,
  disabled,
  onPick,
}: {
  label: string;
  value: ReportReason | undefined;
  disabled: boolean;
  onPick(reason: ReportReason): void;
}) {
  const t = useT();
  return (
    <fieldset class="reasons" disabled={disabled}>
      <legend>{label}</legend>
      {REPORT_REASONS.map((reason) => (
        <label key={reason} class="reasons__item">
          <input
            type="radio"
            name="reason"
            checked={value === reason}
            onChange={() => onPick(reason)}
          />
          {t(`report.${reason}`)}
        </label>
      ))}
    </fieldset>
  );
}
