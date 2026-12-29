import { useRef, useState } from "preact/hooks";
import {
  HINT_PRICE,
  NO_HINT_STARS,
  SOLVE_STARS,
} from "../../core/economy/rules.ts";
import { Medal, MedalColors } from "../badges/Medal";
import { SHAPES } from "../badges/shapes";
import { useT } from "../i18n";
import { useModal } from "../modal";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import "./strings";

/** Short rays around the bulb, each by the piece of its color. */
const RAYS = [
  { color: "coral", d: "M30 58H18" },
  { color: "coral", d: "M42 27L33 19" },
  { color: "sky", d: "M118 27L127 19" },
  { color: "sky", d: "M130 58H142" },
  { color: "sun", d: "M40 88L31 95" },
  { color: "mint", d: "M120 88L129 95" },
];

type Props = {
  balance: number;
  /** Solved or hinted before: there is no no-hint star left to lose. */
  noHintGone: boolean;
  /** How many hints are left, as a text, when they are limited. */
  left?: string;
  /** Pays for the hint; false when it could not. */
  onTake(): Promise<boolean>;
  /** `taken`: show the hint now, the sheet is gone. */
  onClose(taken: boolean): void;
};

/** Asks before a hint costs a star; without enough stars, says how to earn. */
export function HintSheet({
  balance,
  noHintGone,
  left,
  onTake,
  onClose,
}: Props) {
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
        class="dialog hint"
        role="dialog"
        aria-modal="true"
        aria-labelledby="hint-title"
        tabIndex={-1}
      >
        <div class="hint__stage" data-off={!enough || undefined}>
          <span class="hint__balance">
            <span class="sr-only">{t("hint.balance")} </span>
            <Stars n={balance} />
          </span>
          <button
            type="button"
            class="dialog__close hint__close"
            aria-label={t("common.close")}
            onClick={close}
          >
            <Icon name="close" size={16} />
          </button>
          <MedalColors />
          <div class="hint__bulb">
            {enough && (
              <svg class="hint__rays" viewBox="0 0 160 120" aria-hidden="true">
                {RAYS.map(({ color, d }) => (
                  <path key={d} d={d} stroke={`var(--${color})`} />
                ))}
              </svg>
            )}
            <Medal
              shape={SHAPES.bulb}
              share={enough ? 1 : 0}
              assemble={enough}
            />
          </div>
        </div>
        <div class="dialog__body hint__body">
          <h2 id="hint-title" class="hint__title">
            {t(enough ? "hint.title" : "hint.noStars")}
          </h2>
          {left && <p class="note">{left}</p>}
          {enough ? (
            !noHintGone && (
              <p class="note">
                {t("hint.lose")} <Stars n={NO_HINT_STARS} plus />
              </p>
            )
          ) : (
            <p class="note">
              {t("hint.earn", { min: String(SOLVE_STARS.easy) })}{" "}
              <Stars n={SOLVE_STARS.hard} />
            </p>
          )}
          {enough ? (
            <Button class="hint__go" disabled={busy} onClick={take}>
              {t("hint.use")}
              <Stars n={HINT_PRICE} />
            </Button>
          ) : (
            <Button class="hint__go" onClick={close}>
              {t("help.done")}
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
      <bdi>
        {plus && "+"}
        {n}
      </bdi>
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
