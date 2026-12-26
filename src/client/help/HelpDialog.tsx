import type { ComponentType } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { useLocale, useT } from "../i18n";
import { guideUrl } from "../level/feedback.ts";
import { useModal } from "../modal";
import type { ClientType, GuideModule, GuideProps } from "../types/registry";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { GuideFeedback } from "./GuideFeedback";
import { KeysPopover } from "./KeysPopover";
import { prefersStill } from "./script";
import { StepsContext } from "./steps";
import "./help.css";
import "../level/strings";

// "How to play": a modal with a short animated guide per puzzle type, opened by
// the level's "?" button and by itself on the first level of a type. The
// dialog opens in the click's frame with a same-shape placeholder; the guide
// (its scene and CSS) is a lazy chunk per type, loaded when the dialog opens.

type Props = {
  guide: ClientType["guide"];
  /** In English, as the feedback's issue is. */
  typeName: string;
  /** The level the feedback names; none for one that is not public. */
  level?: { id: string; label: string };
  /** The level it is opened on; none on the pages of a whole type. */
  data?: unknown;
  /** The guide has steps: Back and Next show. */
  complex?: boolean;
  /** A countdown runs while the guide is open: say so in one line. */
  clockRuns?: boolean;
  onClose(): void;
};

export function HelpDialog({
  guide,
  typeName,
  level,
  data,
  complex,
  clockRuns,
  onClose,
}: Props) {
  const t = useT();
  const locale = useLocale();
  const ref = useRef<HTMLDivElement>(null);
  const [Guide, setGuide] = useState<ComponentType<GuideProps> | null>(null);
  const [keys, setKeys] = useState<GuideModule["keys"]>([]);
  const [failed, setFailed] = useState(false);
  const [step, setStep] = useState(0);
  const [count, setCount] = useState(1);
  const [replay, setReplay] = useState(0);
  const [calm] = useState(prefersStill);
  const close = useModal(ref, onClose);

  useEffect(() => {
    let live = true;
    guide().then(
      (m) => {
        if (!live) return;
        setGuide(() => m.default);
        setKeys(() => m.keys);
      },
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [guide]);

  const steps = useMemo(() => ({ step, replay, setCount }), [step, replay]);
  const rows = typeof keys === "function" ? keys(data) : keys;
  const last = step >= count - 1;
  return (
    <div class="help-backdrop">
      {/* A click outside the dialog closes it, like Esc */}
      <button
        type="button"
        class="backdrop__bg"
        tabIndex={-1}
        aria-hidden="true"
        onClick={close}
      />
      <div
        ref={ref}
        class="dialog help-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="help-title"
        tabIndex={-1}
      >
        <div class="dialog__header">
          <h2 id="help-title" class="dialog__title">
            {t("level.help")}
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
          {Guide ? (
            <StepsContext.Provider value={steps}>
              <Guide locale={locale} data={data} />
            </StepsContext.Provider>
          ) : failed ? (
            <p class="help-placeholder" role="alert">
              {t("help.error")}
            </p>
          ) : (
            <div class="help-placeholder">
              <span class="wait" role="status" aria-label={t("common.loading")}>
                <span class="spinner" />
              </span>
            </div>
          )}
          {clockRuns && <p class="help-note">{t("help.clockRuns")}</p>}
        </div>
        <div class="dialog__footer">
          <div class="help-tools">
            {Guide && rows.length > 0 && (
              // Shown on computers only (help.css): hover and a fine pointer.
              <KeysPopover rows={rows} label={t("help.keys")} locale={locale} />
            )}
            {Guide && !calm && (
              <Button
                variant="secondary"
                size="sm"
                icon="reset"
                onClick={() => setReplay((n) => n + 1)}
              >
                {t("help.replay")}
              </Button>
            )}
            <GuideFeedback href={guideUrl(typeName, location.origin, level)} />
          </div>
          {complex && Guide && (
            <Button
              variant="secondary"
              size="sm"
              disabled={step === 0}
              onClick={() => setStep(step - 1)}
            >
              {t("help.prev")}
            </Button>
          )}
          {complex && Guide && !last ? (
            <Button size="sm" onClick={() => setStep(step + 1)}>
              {t("help.next")}
            </Button>
          ) : (
            <Button size="sm" onClick={close}>
              {t("help.done")}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
