import type { Level } from "../../core/level.ts";
import { useT } from "../i18n";
import { DifficultyChip } from "../ui/Chip";
import { Icon } from "../ui/Icon";
import "./strings";
import { formatClock } from "./Timer";

type Props = {
  seconds: number;
  difficulty: Level["difficulty"];
  /** The next level's ID in play order; none: only Home. */
  next?: string;
};

/** Rises after the board's solve sheen (shell.css): time, difficulty, what next. */
export function Celebrate({ seconds, difficulty, next }: Props) {
  const t = useT();
  return (
    <section class="card celebrate" aria-live="polite">
      <h2 class="celebrate__label">
        <span class="celebrate__check" aria-hidden="true">
          <Icon name="check" size={12} />
        </span>
        {t("level.solved")}
      </h2>
      <p class="celebrate__time">{formatClock(seconds)}</p>
      <DifficultyChip difficulty={difficulty} />
      <div class="celebrate__actions">
        <a
          class={
            next ? "btn btn--secondary btn--md" : "btn btn--primary btn--md"
          }
          href="/"
        >
          {t("nav.home")}
        </a>
        {next && (
          <a class="btn btn--primary btn--md" href={`/play/${next}`}>
            {t("level.nextLevel")}
            <Icon name="next" size={16} />
          </a>
        )}
      </div>
    </section>
  );
}
