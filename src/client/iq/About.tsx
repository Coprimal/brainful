import { useRef } from "preact/hooks";
import { useT } from "../i18n";
import { useModal } from "../modal";
import { Icon } from "../ui/Icon";
import "./page.css";
import "./strings";

const NOTES = ["clock", "leftOver", "known", "ownScore", "ends", "bandsNote"];

/** What to know of the clock, the score and its bands: a small dialog. */
export function About({
  size,
  onClose,
}: {
  size: string;
  onClose: () => void;
}) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const close = useModal(ref, onClose);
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
        aria-labelledby="iq-about-title"
        tabIndex={-1}
      >
        <div class="dialog__header">
          <h2 id="iq-about-title" class="dialog__title">
            {t("iq.more")}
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
          <ul class="iq-about">
            {NOTES.map((note) => (
              <li key={note}>{t(`iq.${note}`, { size })}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
