import type { ComponentChildren } from "preact";
import { useId, useRef } from "preact/hooks";
import { useT } from "../i18n";
import { useModal } from "../modal";
import { Icon } from "./Icon";

/** A plain dialog: a title with a close button, and what it is about. */
export function Dialog({
  title,
  class: cls = "",
  onClose,
  children,
}: {
  title: ComponentChildren;
  class?: string;
  onClose(): void;
  children: ComponentChildren;
}) {
  const t = useT();
  const id = useId();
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
        class={`dialog ${cls}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        tabIndex={-1}
      >
        <div class="dialog__header">
          <h2 id={id} class="dialog__title">
            {title}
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
        <div class="dialog__body">{children}</div>
      </div>
    </div>
  );
}
