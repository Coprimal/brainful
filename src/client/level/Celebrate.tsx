import type { Earned } from "../../core/economy/solve.ts";
import type { Level } from "../../core/level.ts";
import { useT } from "../i18n";
import { Button } from "../ui/Button";
import { DifficultyChip } from "../ui/Chip";
import { Icon } from "../ui/Icon";
import { Stars } from "./Hints";
import { NextLevel } from "./NextLevel";
import type { RunCard } from "./run.ts";
import "./strings";
import { formatClock } from "./Timer";

type Props = {
  seconds: number;
  /** Null: no chip. */
  difficulty: Level["difficulty"] | null;
  /** Undefined until the solve is saved; null when it was not. */
  earned: Earned | null | undefined;
  /** Without it, an official level's. */
  card?: RunCard;
  /** The next level's ID in play order; none: only the card's action, or Home. */
  next?: string;
  /** The list of this type's levels. */
  typeHref?: string;
  onPlayAgain(): void;
  onShare?(): void;
};

/** What the stars were for, beyond solving the level. */
const BONUSES = ["noHint", "daily", "trio", "streak"] as const;

const OFFICIAL: RunCard = { stars: true, hints: true, note: "level.practice" };

/** Rises after the board's solve sheen (shell.css): time, stars, what next. */
export function Celebrate({
  seconds,
  difficulty,
  earned,
  card = OFFICIAL,
  next,
  typeHref,
  onPlayAgain,
  onShare,
}: Props) {
  const t = useT();
  const total = earned
    ? earned.base + BONUSES.reduce((n, k) => n + earned[k], 0)
    : 0;
  const home = card.action ?? { label: "nav.home", href: "/" };
  return (
    <section class="card celebrate" aria-live="polite">
      <div class="celebrate__row">
        <h2 class="celebrate__label">
          <span class="celebrate__check" aria-hidden="true">
            <Icon name="check" size={12} />
          </span>
          {t("level.solved")}
        </h2>
        {difficulty && <DifficultyChip difficulty={difficulty} />}
        <p class="celebrate__time">{formatClock(seconds)}</p>
      </div>
      {/* Keeps its height while the solve is being saved */}
      {card.stars && earned !== null && (
        <div class="celebrate__row celebrate__stars">
          {earned && total > 0 && (
            <>
              <span class="celebrate__bonuses">
                {BONUSES.filter((k) => earned[k] > 0).map((k) => (
                  <span key={k}>
                    {t(`bonus.${k}`)} <bdi>+{earned[k]}</bdi>
                  </span>
                ))}
              </span>
              <strong class="celebrate__total">
                <Stars n={total} plus />
              </strong>
            </>
          )}
          {earned && total === 0 && card.note && (
            <span class="note">{t(card.note)}</span>
          )}
        </div>
      )}
      {!card.stars && card.note && <p class="note">{t(card.note)}</p>}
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
        {/* An icon beside "Next level": three texts do not fit on a phone */}
        {next && (
          <a
            class="btn btn--icon btn--md btn--secondary"
            href="/"
            aria-label={t("nav.home")}
            data-tip={t("nav.home")}
          >
            <Icon name="home" size={16} />
          </a>
        )}
        <Button variant="secondary" onClick={onPlayAgain}>
          {t("level.playAgain")}
        </Button>
        {next ? (
          <NextLevel next={next} typeHref={typeHref} />
        ) : (
          <a class="btn btn--primary btn--md" href={home.href}>
            {t(home.label)}
          </a>
        )}
      </div>
    </section>
  );
}
