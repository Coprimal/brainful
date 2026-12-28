import { useLanguage, useT } from "../i18n";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { NextLevel } from "./NextLevel";
import type { PastSolve, RunCard } from "./run.ts";
import "./strings";
import { formatClock } from "./Timer";

type Props = {
  solve: PastSolve;
  card: RunCard;
  /** The next level's ID in play order. */
  next?: string;
  /** The list of this type's levels. */
  typeHref?: string;
  onPlayAgain(): void;
  onShare?(): void;
};

/** A level solved before: when, how fast, and what to do now. */
export function SolvedView({
  solve,
  card,
  next,
  typeHref,
  onPlayAgain,
  onShare,
}: Props) {
  const t = useT();
  const language = useLanguage();
  const date = new Date(solve.at).toLocaleDateString(language, {
    dateStyle: "medium",
  });
  return (
    <section class="card">
      <div class="celebrate__row">
        <h2 class="celebrate__label">
          <span class="celebrate__check" aria-hidden="true">
            <Icon name="check" size={12} />
          </span>
          {t("level.solvedOn", { date })}
        </h2>
        {solve.ms !== null && (
          <p class="celebrate__time">{formatClock(solve.ms / 1000)}</p>
        )}
      </div>
      <div class="celebrate__actions">
        {onShare && (
          <Button
            variant="icon"
            class="btn--secondary"
            icon="share"
            label={t("level.share")}
            data-tip={t("level.share")}
            onClick={onShare}
          />
        )}
        <Button variant="secondary" onClick={onPlayAgain}>
          {t("level.playAgain")}
        </Button>
        {next && <NextLevel next={next} typeHref={typeHref} />}
        {!next && card.action && (
          <a class="btn btn--primary btn--md" href={card.action.href}>
            {t(card.action.label)}
          </a>
        )}
      </div>
      {(card.hints || card.note) && (
        <p class="note">
          {card.hints &&
            `${t(solve.hinted ? "level.withHints" : "level.withoutHints")}. `}
          {card.note && t(card.note)}
        </p>
      )}
    </section>
  );
}
