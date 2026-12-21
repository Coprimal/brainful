import { useLocale, useT } from "../i18n";
import type { Solve } from "../store/game.ts";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import "./strings";
import { formatClock } from "./Timer";

type Props = {
  solve: Solve;
  /** The next level's ID in play order. */
  next?: string;
  onPlayAgain(): void;
  onShare(): void;
};

/** A level solved before: when, how fast, and what to do now. */
export function SolvedView({ solve, next, onPlayAgain, onShare }: Props) {
  const t = useT();
  const locale = useLocale();
  const date = new Date(solve.at).toLocaleDateString(locale, {
    dateStyle: "medium",
  });
  return (
    <section class="card">
      <h2 class="celebrate__label">
        <span class="celebrate__check" aria-hidden="true">
          <Icon name="check" size={12} />
        </span>
        {t("level.solvedOn", { date })}
      </h2>
      <p class="celebrate__time">{formatClock(solve.ms / 1000)}</p>
      <p class="note">
        {t(solve.hinted ? "level.withHints" : "level.withoutHints")}
      </p>
      <div class="celebrate__actions">
        <Button variant="secondary" onClick={onPlayAgain}>
          {t("level.playAgain")}
        </Button>
        {next && (
          <a class="btn btn--primary btn--md" href={`/play/${next}`}>
            {t("level.nextLevel")}
            <Icon name="next" size={16} />
          </a>
        )}
      </div>
      <Button variant="ghost" size="sm" icon="share" onClick={onShare}>
        {t("level.share")}
      </Button>
      <p class="note">{t("level.practice")}</p>
    </section>
  );
}
