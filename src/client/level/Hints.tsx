import { useRef } from "preact/hooks";
import type { Hint } from "../../core/level.ts";
import type { Locale } from "../i18n";
import { useT } from "../i18n";
import { useModal } from "../modal";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import "./strings";

type HintsProps = {
  hints: readonly Hint[];
  locale: Locale;
  /** How many hints are revealed (kept by the shell so it survives a close). */
  shown: number;
  onNext(): void;
  onClose(): void;
};

/** Text hints for types without a board hint, one at a time. Plain text only. */
export function HintsSheet({
  hints,
  locale,
  shown,
  onNext,
  onClose,
}: HintsProps) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const close = useModal(ref, onClose);
  const visible = hints.slice(0, shown);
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
        aria-labelledby="hints-title"
        tabIndex={-1}
      >
        <div class="dialog__header">
          <h2 id="hints-title" class="dialog__title">
            {t("level.hintsTitle")}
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
          {visible.length === 0 ? (
            <p class="hints__empty">{t("level.noHints")}</p>
          ) : (
            <ol class="hints__list" aria-live="polite">
              {visible.map((h, i) => (
                <li key={i} class="hints__item">
                  <span class="hints__count">
                    {t("level.hintOf", {
                      n: String(i + 1),
                      total: String(hints.length),
                    })}
                  </span>
                  {h[locale]}
                </li>
              ))}
            </ol>
          )}
        </div>
        <div class="dialog__footer">
          <Button
            variant="secondary"
            size="sm"
            disabled={shown >= hints.length}
            onClick={onNext}
          >
            {t("level.nextHint")}
          </Button>
          <Button size="sm" onClick={close}>
            {t("common.close")}
          </Button>
        </div>
      </div>
    </div>
  );
}
