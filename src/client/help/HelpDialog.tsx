import type { ComponentType } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { useLocale, useT } from "../i18n";
import { useModal } from "../modal";
import type { ClientType, GuideProps } from "../types/registry";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { type KeyRow, prefersStill } from "./script";
import { markSeen } from "./seen";
import { StepsContext } from "./steps";
import "./help.css";
import "../level/strings";

// "How to play": a modal with a short animated guide per puzzle type, opened by
// the level's "?" button and by itself the first time a type is played. The
// dialog opens in the click's frame with a same-shape placeholder; the guide
// (its scene and CSS) is a lazy chunk per type, loaded when the dialog opens.

type Props = {
  /** The type's name: marked as seen when the dialog closes, any way it does. */
  type: string;
  guide: ClientType["guide"];
  /** The guide has steps: Back and Next show. */
  complex?: boolean;
  /** A countdown runs while the guide is open: say so in one line. */
  clockRuns?: boolean;
  onClose(): void;
};

export function HelpDialog({
  type,
  guide,
  complex,
  clockRuns,
  onClose,
}: Props) {
  const t = useT();
  const locale = useLocale();
  const ref = useRef<HTMLDivElement>(null);
  const [Guide, setGuide] = useState<ComponentType<GuideProps> | null>(null);
  const [keys, setKeys] = useState<readonly KeyRow[]>([]);
  const [failed, setFailed] = useState(false);
  const [step, setStep] = useState(0);
  const [count, setCount] = useState(1);
  const [replay, setReplay] = useState(0);
  const [calm] = useState(prefersStill);
  useModal(ref, onClose);

  useEffect(() => {
    let live = true;
    guide().then(
      (m) => {
        if (!live) return;
        setGuide(() => m.default);
        setKeys(m.keys);
      },
      () => live && setFailed(true),
    );
    return () => {
      live = false;
      markSeen(type);
    };
  }, [type, guide]);

  const steps = useMemo(() => ({ step, replay, setCount }), [step, replay]);
  const last = step >= count - 1;
  return (
    <div class="help-backdrop">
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
            onClick={onClose}
          >
            <Icon name="close" size={16} />
          </button>
        </div>
        <div class="dialog__body">
          {Guide ? (
            <StepsContext.Provider value={steps}>
              <Guide locale={locale} />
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
          {Guide && keys.length > 0 && (
            // Shown on computers only (help.css): hover and a fine pointer.
            // Collapsed by default; the summary opens and closes the list.
            <details class="help-keys">
              <summary class="help-keys__title">
                <Icon name="next" size={14} class="help-keys__chevron" />
                {t("help.keys")}
              </summary>
              <ul class="help-keys__list">
                {keys.map((row) => (
                  <li key={row.keys.join(" ")} class="help-keys__row">
                    <span class="help-keys__caps">
                      {row.keys.map((k) => (
                        <kbd key={k} class="kbd">
                          {k}
                        </kbd>
                      ))}
                    </span>
                    <span>{row.text[locale]}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
          {clockRuns && <p class="help-note">{t("help.clockRuns")}</p>}
        </div>
        <div class="dialog__footer">
          {Guide && !calm && (
            <Button
              variant="ghost"
              size="sm"
              icon="reset"
              class="help-replay"
              onClick={() => setReplay((n) => n + 1)}
            >
              {t("help.replay")}
            </Button>
          )}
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
            <Button size="sm" onClick={onClose}>
              {t("help.done")}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
