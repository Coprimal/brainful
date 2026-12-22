import { useRef } from "preact/hooks";
import { useT } from "../i18n";
import { useModal } from "../modal";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import "./strings";

/** Asks before Reset clears the moves on the board. */
export function ResetDialog({
  onClose,
}: {
  /** `reset`: clear the board now, the dialog is gone. */
  onClose(reset: boolean): void;
}) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const confirmed = useRef(false);
  const close = useModal(ref, () => onClose(confirmed.current));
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
        aria-labelledby="reset-title"
        tabIndex={-1}
      >
        <div class="dialog__header">
          <h2 id="reset-title" class="dialog__title">
            {t("reset.title")}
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
          <p>{t("reset.text")}</p>
        </div>
        <div class="dialog__footer">
          <Button variant="secondary" size="sm" onClick={close}>
            {t("common.cancel")}
          </Button>
          <Button
            size="sm"
            onClick={() => {
              confirmed.current = true;
              close();
            }}
          >
            {t("common.reset")}
          </Button>
        </div>
      </div>
    </div>
  );
}
