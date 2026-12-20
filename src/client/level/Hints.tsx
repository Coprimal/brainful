import { useEffect, useRef, useState } from "preact/hooks";
import type { Hint } from "../../core/level.ts";
import type { Locale } from "../i18n";
import { useT } from "../i18n";
import { useModal } from "../modal";
import { Button } from "../ui/Button";
import "./strings";

const EXIT_MS = 120; // a little under --dur-fast: the exit is faster

type HintsProps = {
  hints: readonly Hint[];
  locale: Locale;
  /** How many hints are revealed (kept by the shell so it survives a close). */
  shown: number;
  onNext(): void;
  onClose(): void;
};

/** Bottom sheet: reveals the hints one at a time. Hint text is plain text. */
export function HintsSheet({
  hints,
  locale,
  shown,
  onNext,
  onClose,
}: HintsProps) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const closing = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const close = () => {
    if (closing.current) return;
    closing.current = true;
    setOpen(false);
    timer.current = setTimeout(onClose, EXIT_MS);
  };
  useModal(ref, close);
  useEffect(() => {
    // Two frames so the closed state is painted and the transition runs.
    let inner = 0;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => setOpen(true));
    });
    return () => {
      cancelAnimationFrame(outer);
      cancelAnimationFrame(inner);
      clearTimeout(timer.current);
    };
  }, []);
  const visible = hints.slice(0, shown);
  return (
    <div class={open ? "sheet sheet--open" : "sheet"}>
      <button
        type="button"
        class="sheet__bg"
        tabIndex={-1}
        aria-hidden="true"
        onClick={close}
      />
      <div
        ref={ref}
        class="sheet__panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="hints-title"
        tabIndex={-1}
      >
        <h2 id="hints-title" class="sheet__title">
          {t("level.hintsTitle")}
        </h2>
        {visible.length === 0 ? (
          <p class="sheet__empty">{t("level.noHints")}</p>
        ) : (
          <ol class="sheet__list" aria-live="polite">
            {visible.map((h, i) => (
              <li key={i} class="sheet__hint">
                <span class="sheet__count">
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
        <div class="sheet__actions">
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
