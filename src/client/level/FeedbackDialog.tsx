import { useRef, useState } from "preact/hooks";
import type { Level } from "../../core/level.ts";
import { VOTES, type Vote } from "../../core/vote.ts";
import { api } from "../api.ts";
import { useT } from "../i18n";
import { useModal } from "../modal";
import { DIFFICULTIES } from "../store/prefs.ts";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { toast } from "../ui/Toast";
import { problemUrl } from "./feedback.ts";
import "./strings";
import { sendVerdict, useJudge } from "./verdict.ts";

/** What the player can tell us about a level. */
export function FeedbackDialog({
  level,
  typeName,
  onClose,
}: {
  level: Level;
  /** In English, as the issue is. */
  typeName: string;
  onClose(): void;
}) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const close = useModal(ref, onClose);
  const [busy, setBusy] = useState(false);
  const judge = useJudge();
  const [note, setNote] = useState("");

  const vote = (v: Vote) =>
    api("POST", "/api/votes", { levelId: level.id, vote: v });
  const send = async (answer: Promise<unknown>) => {
    setBusy(true);
    try {
      await answer;
      toast(t("feedback.thanks"));
      close();
    } catch {
      toast(t("common.failed"));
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
        aria-labelledby="feedback-title"
        tabIndex={-1}
      >
        <div class="dialog__header">
          <h2 id="feedback-title" class="dialog__title">
            {t("feedback.title")}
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
          {judge ? (
            <fieldset class="feedback__judge" disabled={busy}>
              <legend>{t("feedback.judge")}</legend>
              <textarea
                class="input"
                rows={2}
                maxLength={500}
                aria-label={t("feedback.note")}
                placeholder={t("feedback.note")}
                value={note}
                onInput={(e) => setNote(e.currentTarget.value)}
              />
              <div class="feedback__verdicts">
                {DIFFICULTIES.map((verdict) => (
                  <Button
                    key={verdict}
                    variant="secondary"
                    onClick={() => send(sendVerdict(level, verdict, note))}
                  >
                    {t(`difficulty.${verdict}`)}
                  </Button>
                ))}
              </div>
            </fieldset>
          ) : (
            VOTES[level.difficulty].map((v) => (
              <button
                key={v}
                type="button"
                class="feedback__option"
                disabled={busy}
                onClick={() => send(vote(v))}
              >
                <Icon name={v === "too-hard" ? "up" : "down"} size={20} />
                <span class="feedback__name">
                  {t(`feedback.${v}`, {
                    difficulty: t(`difficulty.${level.difficulty}`),
                  })}
                </span>
              </button>
            ))
          )}
          <a
            class="feedback__option"
            href={problemUrl(level, typeName, location.origin)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={close}
          >
            <Icon name="flag" size={20} />
            <span>
              <span class="feedback__name">{t("feedback.problem")}</span>
              <span class="feedback__text">{t("feedback.problemText")}</span>
            </span>
          </a>
        </div>
      </div>
    </div>
  );
}
