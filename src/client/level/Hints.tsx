import { useRef, useState } from "preact/hooks";
import {
  HINT_PRICE,
  NO_HINT_STARS,
  SOLVE_STARS,
} from "../../core/economy/rules.ts";
import { useT } from "../i18n";
import { useModal } from "../modal";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import "./strings";

type Props = {
  balance: number;
  /** Solved or hinted before: there is no no-hint star left to lose. */
  noHintGone: boolean;
  /** Pays for the hint; false when it could not. */
  onTake(): Promise<boolean>;
  /** `taken`: show the hint now, the sheet is gone. */
  onClose(taken: boolean): void;
};

/** Asks before a hint costs a star; without enough stars, says how to earn. */
export function HintSheet({ balance, noHintGone, onTake, onClose }: Props) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const taken = useRef(false);
  const [busy, setBusy] = useState(false);
  const close = useModal(ref, () => onClose(taken.current));
  const enough = balance >= HINT_PRICE;
  const take = async () => {
    setBusy(true);
    taken.current = await onTake();
    setBusy(false);
    if (taken.current) close();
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
        aria-labelledby="hint-title"
        tabIndex={-1}
      >
        <div class="dialog__header">
          <h2 id="hint-title" class="dialog__title">
            {t(enough ? "hint.title" : "hint.noStars")}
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
          <p>
            {enough
              ? t("hint.text")
              : t("hint.earn", {
                  price: String(HINT_PRICE),
                  min: String(SOLVE_STARS.easy),
                  max: String(SOLVE_STARS.hard),
                  extra: String(NO_HINT_STARS),
                })}
          </p>
          {enough && !noHintGone && (
            <p class="note">{t("hint.lose", { n: String(NO_HINT_STARS) })}</p>
          )}
          <p class="hint__balance">
            {t("hint.balance")}
            <Stars n={balance} />
          </p>
        </div>
        <div class="dialog__footer">
          <Button
            variant={enough ? "secondary" : "primary"}
            size="sm"
            onClick={close}
          >
            {t(enough ? "common.cancel" : "help.done")}
          </Button>
          {enough && (
            <Button size="sm" disabled={busy} onClick={take}>
              {t("hint.use")}
              <Stars n={HINT_PRICE} />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

/** A number of stars: "3" and a filled star. */
export function Stars({ n, plus }: { n: number; plus?: boolean }) {
  const t = useT();
  return (
    <span class="stars">
      {plus && "+"}
      {n}
      <Icon
        name="star"
        size={14}
        filled
        title={t("star.name")}
        class="stars__icon"
      />
    </span>
  );
}
